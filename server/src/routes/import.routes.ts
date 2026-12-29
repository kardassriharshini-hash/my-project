import { Router, Request, Response, NextFunction } from 'express';
import multer from 'multer';
import * as XLSX from 'xlsx';
import { AssignmentMethod, CustomerPriority, CustomerStatus, Prisma, UserRole } from '@prisma/client';
import { prisma } from '../config/prisma';
import { authenticate } from '../middleware/auth';
import { AppError } from '../middleware/errorHandler';
import { isValidMobile, normalizeMobile } from '../utils/phone';
import { formatCustomerCode, getNextCustomerSequence } from '../utils/idGenerator';
import { parseBudgetAmount } from '../utils/dates';
import { getWorkloadPool, pickNextFromPool } from '../services/assignmentService';

const router = Router();
router.use(authenticate);

const upload = multer({
  storage: multer.memoryStorage(),
  limits: { fileSize: 15 * 1024 * 1024 }, // 15 MB
  fileFilter: (_req, file, cb) => {
    const name = file.originalname.toLowerCase();
    if (name.endsWith('.xlsx') || name.endsWith('.xls') || name.endsWith('.csv')) {
      cb(null, true);
    } else {
      cb(new Error('Invalid file type'));
    }
  },
});

const HEADER_ALIASES: Record<string, string[]> = {
  fullName: ['full name', 'name', 'customer name', 'client name', 'lead name', 'buyer name', 'fullname'],
  primaryMobile: ['mobile', 'phone', 'primary mobile', 'primary number', 'phone number', 'mobile number', 'contact', 'contact number', 'whatsapp', 'cell'],
  altMobile: ['alt mobile', 'alternative mobile', 'secondary phone', 'secondary mobile', 'alt phone', 'alternate number', 'other phone'],
  interestedPropertyType: ['property type', 'interested property type', 'type', 'category', 'unit type', 'bhk', 'configuration'],
  propertyLocation: ['location', 'property location', 'area', 'city', 'locality', 'preferred location', 'project'],
  budget: ['budget', 'customer budget', 'price range', 'max budget', 'amount'],
  requirements: ['requirements', 'customer requirements', 'requirement', 'preference', 'preferences', 'details'],
  priority: ['priority', 'customer priority', 'lead priority'],
  status: ['status', 'customer status', 'lead status'],
  additionalNotes: ['notes', 'additional notes', 'remarks', 'comment', 'comments', 'description'],
};

function autoDetectMapping(headers: string[]): Record<string, string> {
  const mapping: Record<string, string> = {};
  const usedHeaders = new Set<string>();

  for (const [field, aliases] of Object.entries(HEADER_ALIASES)) {
    for (const h of headers) {
      if (usedHeaders.has(h)) continue;
      const lower = h.trim().toLowerCase().replace(/[_-]+/g, ' ');
      if (aliases.includes(lower) || aliases.some((a) => lower.includes(a))) {
        mapping[field] = h;
        usedHeaders.add(h);
        break;
      }
    }
  }
  return mapping;
}

function parseSpreadsheet(buffer: Buffer): { headers: string[]; rows: Array<Record<string, unknown>> } {
  const wb = XLSX.read(buffer, { type: 'buffer', raw: false });
  const firstSheet = wb.SheetNames[0];
  if (!firstSheet) throw new AppError(400, 'The uploaded file has no sheets.');
  const ws = wb.Sheets[firstSheet];
  const rows = XLSX.utils.sheet_to_json<Record<string, unknown>>(ws, { defval: '' });
  if (rows.length === 0) throw new AppError(400, 'The uploaded file contains no data rows.');
  const headers = Object.keys(rows[0]);
  return { headers, rows };
}

function mapPriority(raw: unknown): CustomerPriority {
  const s = String(raw || '').trim().toUpperCase();
  if (s === 'HIGH' || s === 'HOT') return CustomerPriority.HIGH;
  if (s === 'LOW' || s === 'COLD') return CustomerPriority.LOW;
  return CustomerPriority.MEDIUM;
}

function mapStatus(raw: unknown): CustomerStatus {
  const s = String(raw || '').trim().toUpperCase().replace(/\s+/g, '_');
  if (Object.values(CustomerStatus).includes(s as CustomerStatus)) return s as CustomerStatus;
  if (s === 'INTERESTED') return CustomerStatus.BUY;
  if (s === 'CALLBACK') return CustomerStatus.CALLBACK_REQUESTED;
  return CustomerStatus.NEW;
}

/**
 * Step 1: Upload and preview headers + auto-detected mapping + sample rows
 */
router.post('/preview', upload.single('file'), async (req: Request, res: Response, next: NextFunction) => {
  try {
    if (!req.file) throw new AppError(400, 'Please upload an Excel (.xlsx, .xls) or CSV (.csv) file.');
    const { headers, rows } = parseSpreadsheet(req.file.buffer);
    const suggestedMapping = autoDetectMapping(headers);

    res.json({
      fileName: req.file.originalname,
      totalRows: rows.length,
      headers,
      suggestedMapping,
      sampleRows: rows.slice(0, 10),
    });
  } catch (err) {
    next(err);
  }
});

/**
 * Step 2: Validate all rows against column mapping, duplicates in file, and existing DB numbers
 */
router.post('/validate', upload.single('file'), async (req: Request, res: Response, next: NextFunction) => {
  try {
    if (!req.file) throw new AppError(400, 'File is required for validation.');
    const mapping = JSON.parse(String(req.body.mapping || '{}')) as Record<string, string>;
    if (!mapping.fullName || !mapping.primaryMobile) {
      throw new AppError(400, 'Please map both Full Name and Primary Mobile columns.');
    }

    const { rows } = parseSpreadsheet(req.file.buffer);

    // Collect all candidate normalized mobiles for a fast single/chunked DB check
    const seenInFile = new Set<string>();
    const candidateMobiles: string[] = [];

    for (const row of rows) {
      const m = normalizeMobile(row[mapping.primaryMobile]);
      if (isValidMobile(m)) candidateMobiles.push(m!);
    }

    const existingMobiles = new Set<string>();
    const chunkSize = 2000;
    for (let i = 0; i < candidateMobiles.length; i += chunkSize) {
      const chunk = candidateMobiles.slice(i, i + chunkSize);
      const found = await prisma.customer.findMany({
        where: { primaryMobile: { in: chunk } },
        select: { primaryMobile: true },
      });
      for (const f of found) existingMobiles.add(f.primaryMobile);
    }

    let validCount = 0;
    let duplicateInFileCount = 0;
    let duplicateInDbCount = 0;
    let invalidCount = 0;
    const issues: Array<{ rowNumber: number; name: string; mobile: string; reason: string }> = [];
    const previewValid: Array<Record<string, string>> = [];

    rows.forEach((row, idx) => {
      const rowNumber = idx + 2; // +2 for header row & 1-indexing
      const fullName = String(row[mapping.fullName] ?? '').trim();
      const rawMobile = String(row[mapping.primaryMobile] ?? '').trim();
      const normMobile = normalizeMobile(rawMobile);

      if (!fullName || fullName.length < 2) {
        invalidCount += 1;
        if (issues.length < 200) issues.push({ rowNumber, name: fullName || '(empty)', mobile: rawMobile, reason: 'Missing or invalid name' });
        return;
      }
      if (!isValidMobile(normMobile)) {
        invalidCount += 1;
        if (issues.length < 200) issues.push({ rowNumber, name: fullName, mobile: rawMobile || '(empty)', reason: 'Invalid mobile number (must be 10-15 digits)' });
        return;
      }
      if (seenInFile.has(normMobile!)) {
        duplicateInFileCount += 1;
        if (issues.length < 200) issues.push({ rowNumber, name: fullName, mobile: normMobile!, reason: 'Duplicate mobile number within uploaded file' });
        return;
      }
      seenInFile.add(normMobile!);

      if (existingMobiles.has(normMobile!)) {
        duplicateInDbCount += 1;
        if (issues.length < 200) issues.push({ rowNumber, name: fullName, mobile: normMobile!, reason: 'Mobile number already exists in database' });
        return;
      }

      validCount += 1;
      if (previewValid.length < 15) {
        previewValid.push({
          rowNumber: String(rowNumber),
          fullName,
          primaryMobile: normMobile!,
          propertyType: mapping.interestedPropertyType ? String(row[mapping.interestedPropertyType] ?? '').trim() : '',
          location: mapping.propertyLocation ? String(row[mapping.propertyLocation] ?? '').trim() : '',
          budget: mapping.budget ? String(row[mapping.budget] ?? '').trim() : '',
        });
      }
    });

    res.json({
      totalRows: rows.length,
      validCount,
      duplicateInFileCount,
      duplicateInDbCount,
      invalidCount,
      issues,
      previewValid,
    });
  } catch (err) {
    next(err);
  }
});

/**
 * Step 3: Confirm & bulk import valid records efficiently in batches of 500
 */
router.post('/confirm', upload.single('file'), async (req: Request, res: Response, next: NextFunction) => {
  try {
    if (!req.file) throw new AppError(400, 'File is required for import.');
    const mapping = JSON.parse(String(req.body.mapping || '{}')) as Record<string, string>;
    const assignmentMode = String(req.body.assignmentMode || 'self'); // 'self' | 'auto' | 'employee' | 'unassigned'
    const targetEmployeeId = req.body.assignedEmployeeId ? String(req.body.assignedEmployeeId) : null;

    if (!mapping.fullName || !mapping.primaryMobile) {
      throw new AppError(400, 'Please map both Full Name and Primary Mobile columns.');
    }

    const { rows } = parseSpreadsheet(req.file.buffer);
    const isAdmin = req.user!.role === UserRole.ADMIN;

    // Fetch existing mobiles in chunks
    const candidateMobiles = rows
      .map((r) => normalizeMobile(r[mapping.primaryMobile]))
      .filter((m): m is string => isValidMobile(m));

    const existingMobiles = new Set<string>();
    for (let i = 0; i < candidateMobiles.length; i += 2000) {
      const found = await prisma.customer.findMany({
        where: { primaryMobile: { in: candidateMobiles.slice(i, i + 2000) } },
        select: { primaryMobile: true },
      });
      for (const f of found) existingMobiles.add(f.primaryMobile);
    }

    const pool = isAdmin && assignmentMode === 'auto' ? await getWorkloadPool() : [];
    const now = new Date();
    const nowMs = now.getTime();
    let seq = await getNextCustomerSequence(prisma);

    const seenInFile = new Set<string>();
    const toCreate: Prisma.CustomerCreateManyInput[] = [];
    const assignmentLogs: Array<{ primaryMobile: string; toEmployeeId: string; method: AssignmentMethod }> = [];
    let skippedDuplicates = 0;
    let failedInvalid = 0;

    rows.forEach((row, idx) => {
      const fullName = String(row[mapping.fullName] ?? '').trim();
      const normMobile = normalizeMobile(row[mapping.primaryMobile]);

      if (!fullName || fullName.length < 2 || !isValidMobile(normMobile)) {
        failedInvalid += 1;
        return;
      }
      if (seenInFile.has(normMobile!) || existingMobiles.has(normMobile!)) {
        skippedDuplicates += 1;
        return;
      }
      seenInFile.add(normMobile!);

      const altRaw = mapping.altMobile ? normalizeMobile(row[mapping.altMobile]) : null;
      const altMobile = isValidMobile(altRaw) ? altRaw : null;
      const { amount: budgetAmount, label: budgetLabel } = mapping.budget
        ? parseBudgetAmount(row[mapping.budget])
        : { amount: null, label: null };

      let empId: string | null = null;
      let assignMethod: AssignmentMethod = AssignmentMethod.MANUAL;

      if (!isAdmin) {
        empId = req.user!.employeeId;
      } else if (assignmentMode === 'auto' && pool.length > 0) {
        const picked = pickNextFromPool(pool, nowMs + idx);
        empId = picked?.id ?? null;
        assignMethod = AssignmentMethod.AUTO;
      } else if (assignmentMode === 'employee' && targetEmployeeId) {
        empId = targetEmployeeId;
      }

      toCreate.push({
        customerCode: formatCustomerCode(seq++),
        fullName,
        primaryMobile: normMobile!,
        altMobile,
        interestedPropertyType: mapping.interestedPropertyType ? String(row[mapping.interestedPropertyType] ?? '').trim() || null : null,
        propertyLocation: mapping.propertyLocation ? String(row[mapping.propertyLocation] ?? '').trim() || null : null,
        budgetAmount,
        budgetLabel,
        requirements: mapping.requirements ? String(row[mapping.requirements] ?? '').trim() || null : null,
        assignedEmployeeId: empId,
        createdByUserId: req.user!.id,
        priority: mapping.priority ? mapPriority(row[mapping.priority]) : CustomerPriority.MEDIUM,
        status: mapping.status ? mapStatus(row[mapping.status]) : CustomerStatus.NEW,
        additionalNotes: mapping.additionalNotes ? String(row[mapping.additionalNotes] ?? '').trim() || null : null,
      });

      if (empId) {
        assignmentLogs.push({ primaryMobile: normMobile!, toEmployeeId: empId, method: assignMethod });
      }
    });

    // Batch insert in chunks of 500
    let insertedCount = 0;
    const batchSize = 500;
    for (let i = 0; i < toCreate.length; i += batchSize) {
      const batch = toCreate.slice(i, i + batchSize);
      const resInsert = await prisma.customer.createMany({
        data: batch,
        skipDuplicates: true,
      });
      insertedCount += resInsert.count;
    }

    // Record assignment audit history in batches
    if (assignmentLogs.length > 0) {
      const createdMobiles = assignmentLogs.map((a) => a.primaryMobile);
      const idByMobile = new Map<string, string>();
      for (let i = 0; i < createdMobiles.length; i += 2000) {
        const found = await prisma.customer.findMany({
          where: { primaryMobile: { in: createdMobiles.slice(i, i + 2000) } },
          select: { id: true, primaryMobile: true },
        });
        for (const f of found) idByMobile.set(f.primaryMobile, f.id);
      }

      const historyBatch: Prisma.CustomerAssignmentCreateManyInput[] = [];
      for (const a of assignmentLogs) {
        const customerId = idByMobile.get(a.primaryMobile);
        if (!customerId) continue;
        historyBatch.push({
          customerId,
          toEmployeeId: a.toEmployeeId,
          assignedByUserId: req.user!.id,
          method: a.method,
          reason: 'Bulk Excel/CSV import',
          assignedAt: now,
        });
      }
      for (let i = 0; i < historyBatch.length; i += batchSize) {
        await prisma.customerAssignment.createMany({ data: historyBatch.slice(i, i + batchSize) });
      }
    }

    res.status(201).json({
      message: `Import complete: ${insertedCount} customer(s) added.`,
      summary: {
        totalRows: rows.length,
        successCount: insertedCount,
        duplicateCount: skippedDuplicates,
        invalidCount: failedInvalid,
        failedCount: skippedDuplicates + failedInvalid,
      },
    });
  } catch (err) {
    next(err);
  }
});

/**
 * Download sample Excel import template
 */
router.get('/template', (_req: Request, res: Response) => {
  const sample = [
    {
      'Full Name': 'Example Buyer',
      'Primary Mobile': '9876543210',
      'Alt Mobile': '',
      'Property Type': 'Apartment',
      'Location': 'Whitefield',
      'Budget': '85 Lakh',
      'Requirements': '3 BHK ready to move',
      'Priority': 'HIGH',
      'Notes': 'Sample row - replace with your real customer records',
    },
  ];
  const ws = XLSX.utils.json_to_sheet(sample);
  const wb = XLSX.utils.book_new();
  XLSX.utils.book_append_sheet(wb, ws, 'Customers');
  const buf = XLSX.write(wb, { type: 'buffer', bookType: 'xlsx' }) as Buffer;
  res.setHeader('Content-Type', 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet');
  res.setHeader('Content-Disposition', 'attachment; filename="call-reminder-import-template.xlsx"');
  res.send(buf);
});

export default router;
