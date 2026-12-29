import { Router, Request, Response, NextFunction } from 'express';
import { z } from 'zod';
import * as XLSX from 'xlsx';
import { AssignmentMethod, CustomerPriority, CustomerStatus, NotificationType, Prisma, UserRole } from '@prisma/client';
import { prisma } from '../config/prisma';
import { authenticate } from '../middleware/auth';
import { validateBody } from '../middleware/validate';
import { AppError } from '../middleware/errorHandler';
import { isValidMobile, normalizeMobile } from '../utils/phone';
import { generateNextCustomerCode } from '../utils/idGenerator';
import { combineDateAndTime, endOfDay, getTodayDateString, parseBudgetAmount, startOfDay } from '../utils/dates';
import { assignCustomerToEmployee, pickBalancedEmployee } from '../services/assignmentService';

const router = Router();
router.use(authenticate);

const createCustomerSchema = z.object({
  fullName: z.string().trim().min(2, 'Customer full name is required.').max(140),
  primaryMobile: z.string().trim().min(10, 'Primary mobile number is required.').max(20),
  altMobile: z.string().trim().max(20).optional().nullable(),
  interestedPropertyType: z.string().trim().max(80).optional().nullable(),
  propertyLocation: z.string().trim().max(160).optional().nullable(),
  budget: z.union([z.number(), z.string()]).optional().nullable(),
  requirements: z.string().trim().max(1000).optional().nullable(),
  assignedEmployeeId: z.string().trim().optional().nullable(),
  autoAssign: z.boolean().optional(),
  priority: z.nativeEnum(CustomerPriority).optional(),
  status: z.nativeEnum(CustomerStatus).optional(),
  nextFollowUpDate: z.string().trim().optional().nullable(),
  nextFollowUpTime: z.string().trim().optional().nullable(),
  additionalNotes: z.string().trim().max(2000).optional().nullable(),
});

const updateCustomerSchema = createCustomerSchema.partial();

const reassignSchema = z.object({
  toEmployeeId: z.string().min(1, 'Please select an employee.'),
  reason: z.string().trim().max(300).optional(),
});

function buildScopeWhere(req: Request): Prisma.CustomerWhereInput {
  if (req.user!.role === UserRole.ADMIN) return {};
  return { assignedEmployeeId: req.user!.employeeId || '__none__' };
}

router.get('/', async (req: Request, res: Response, next: NextFunction) => {
  try {
    const page = Math.max(1, parseInt(String(req.query.page || '1'), 10));
    const limit = Math.min(100, Math.max(5, parseInt(String(req.query.limit || '20'), 10)));
    const search = String(req.query.search || '').trim();
    const status = String(req.query.status || '').trim().toUpperCase();
    const priority = String(req.query.priority || '').trim().toUpperCase();
    const propertyType = String(req.query.propertyType || '').trim();
    const location = String(req.query.location || '').trim();
    const employeeId = String(req.query.employeeId || '').trim();
    const followUp = String(req.query.followUp || '').trim().toLowerCase();
    const sortBy = String(req.query.sortBy || 'createdAt');
    const sortOrder = String(req.query.sortOrder || 'desc').toLowerCase() === 'asc' ? 'asc' : 'desc';

    const where: Prisma.CustomerWhereInput = { ...buildScopeWhere(req) };
    const andClauses: Prisma.CustomerWhereInput[] = [];

    if (search) {
      andClauses.push({
        OR: [
          { fullName: { contains: search, mode: 'insensitive' } },
          { customerCode: { contains: search, mode: 'insensitive' } },
          { primaryMobile: { contains: search.replace(/\D/g, '') || search } },
          { altMobile: { contains: search.replace(/\D/g, '') || search } },
          { propertyLocation: { contains: search, mode: 'insensitive' } },
          { interestedPropertyType: { contains: search, mode: 'insensitive' } },
        ],
      });
    }

    if (status && Object.values(CustomerStatus).includes(status as CustomerStatus)) {
      andClauses.push({ status: status as CustomerStatus });
    }
    if (priority && Object.values(CustomerPriority).includes(priority as CustomerPriority)) {
      andClauses.push({ priority: priority as CustomerPriority });
    }
    if (propertyType) {
      andClauses.push({ interestedPropertyType: { equals: propertyType, mode: 'insensitive' } });
    }
    if (location) {
      andClauses.push({ propertyLocation: { contains: location, mode: 'insensitive' } });
    }
    if (req.user!.role === UserRole.ADMIN && employeeId) {
      if (employeeId === 'unassigned') {
        andClauses.push({ assignedEmployeeId: null });
      } else {
        andClauses.push({ assignedEmployeeId: employeeId });
      }
    }
    if (followUp === 'today') {
      andClauses.push({ nextFollowUpDate: { gte: startOfDay(), lte: endOfDay() } });
    } else if (followUp === 'overdue') {
      andClauses.push({ nextFollowUpDate: { lt: startOfDay() } });
    } else if (followUp === 'none') {
      andClauses.push({ nextFollowUpDate: null });
    }

    if (andClauses.length > 0) where.AND = andClauses;

    const allowedSort: Record<string, Prisma.CustomerOrderByWithRelationInput> = {
      createdAt: { createdAt: sortOrder },
      updatedAt: { updatedAt: sortOrder },
      fullName: { fullName: sortOrder },
      budgetAmount: { budgetAmount: sortOrder },
      nextFollowUpDate: { nextFollowUpDate: sortOrder },
      lastContactDate: { lastContactDate: sortOrder },
      priority: { priority: sortOrder },
      aiScore: { aiScore: sortOrder },
    };

    const isAdmin = req.user!.role === UserRole.ADMIN;

    const [total, customers] = await Promise.all([
      prisma.customer.count({ where }),
      prisma.customer.findMany({
        where,
        select: {
          id: true,
          customerCode: true,
          fullName: true,
          primaryMobile: true,
          altMobile: true,
          interestedPropertyType: true,
          propertyLocation: true,
          budgetAmount: true,
          budgetLabel: true,
          requirements: true,
          assignedEmployeeId: true,
          priority: true,
          aiScore: true,
          aiInterestLevel: true,
          aiSummary: true,
          status: true,
          lastContactDate: true,
          nextFollowUpDate: true,
          nextFollowUpTime: true,
          // Keep employee personal notes private in Admin list view
          additionalNotes: !isAdmin,
          createdAt: true,
          updatedAt: true,
          assignedEmployee: {
            select: {
              id: true,
              employeeCode: true,
              user: { select: { fullName: true } },
            },
          },
          _count: {
            select: {
              calls: true,
              reminders: { where: { status: { in: ['PENDING', 'OVERDUE'] } } },
            },
          },
        },
        orderBy: allowedSort[sortBy] || { createdAt: 'desc' },
        skip: (page - 1) * limit,
        take: limit,
      }),
    ]);

    res.json({
      customers,
      pagination: {
        page,
        limit,
        total,
        totalPages: Math.max(1, Math.ceil(total / limit)),
      },
    });
  } catch (err) {
    next(err);
  }
});

router.get('/export', async (req: Request, res: Response, next: NextFunction) => {
  try {
    const format = String(req.query.format || 'xlsx').toLowerCase() === 'csv' ? 'csv' : 'xlsx';
    const isAdmin = req.user!.role === UserRole.ADMIN;
    const where: Prisma.CustomerWhereInput = { ...buildScopeWhere(req) };

    const customers = await prisma.customer.findMany({
      where,
      include: {
        assignedEmployee: { select: { employeeCode: true, user: { select: { fullName: true } } } },
        _count: { select: { calls: true, reminders: true } },
      },
      orderBy: { createdAt: 'desc' },
      take: 10000,
    });

    const rows = customers.map((c) => ({
      'Customer ID': c.customerCode,
      'Full Name': c.fullName,
      'Primary Mobile': c.primaryMobile,
      'Alt Mobile': c.altMobile || '',
      'Property Type': c.interestedPropertyType || '',
      'Location': c.propertyLocation || '',
      'Budget': c.budgetLabel || (c.budgetAmount ? String(c.budgetAmount) : ''),
      'Requirements': c.requirements || '',
      'Assigned Employee': c.assignedEmployee?.user.fullName || 'Unassigned',
      'Priority': c.priority,
      'AI Score': c.aiScore ?? '',
      'Status': c.status,
      'Last Contact': c.lastContactDate ? c.lastContactDate.toISOString().slice(0, 10) : '',
      'Next Follow-up Date': c.nextFollowUpDate ? getTodayDateString(c.nextFollowUpDate) : '',
      'Next Follow-up Time': c.nextFollowUpTime || '',
      'Total Calls': c._count.calls,
      ...(isAdmin ? {} : { 'Notes': c.additionalNotes || '' }),
    }));

    const ws = XLSX.utils.json_to_sheet(rows);
    const wb = XLSX.utils.book_new();
    XLSX.utils.book_append_sheet(wb, ws, 'Customers');

    const dateTag = getTodayDateString();
    if (format === 'csv') {
      const csv = XLSX.utils.sheet_to_csv(ws);
      res.setHeader('Content-Type', 'text/csv; charset=utf-8');
      res.setHeader('Content-Disposition', `attachment; filename="call-reminder-customers-${dateTag}.csv"`);
      res.send(csv);
    } else {
      const buf = XLSX.write(wb, { type: 'buffer', bookType: 'xlsx' }) as Buffer;
      res.setHeader('Content-Type', 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet');
      res.setHeader('Content-Disposition', `attachment; filename="call-reminder-customers-${dateTag}.xlsx"`);
      res.send(buf);
    }
  } catch (err) {
    next(err);
  }
});

router.get('/:id', async (req: Request, res: Response, next: NextFunction) => {
  try {
    const isAdmin = req.user!.role === UserRole.ADMIN;
    const customer = await prisma.customer.findUnique({
      where: { id: req.params.id },
      include: {
        assignedEmployee: {
          select: { id: true, employeeCode: true, department: true, user: { select: { fullName: true, email: true, phone: true } } },
        },
        calls: {
          orderBy: { callDate: 'desc' },
          select: {
            id: true,
            callDate: true,
            callTime: true,
            callDurationSeconds: true,
            callDirection: true,
            callStatus: true,
            // Respect privacy rule: Admin reports focus on outcomes/metrics rather than private call notes
            callNotes: !isAdmin,
            source: true,
            createdAt: true,
            employee: { select: { id: true, employeeCode: true, user: { select: { fullName: true } } } },
          },
        },
        reminders: {
          orderBy: { scheduledAt: 'desc' },
          select: {
            id: true,
            scheduledAt: true,
            scheduledDate: true,
            scheduledTime: true,
            reason: true,
            notes: !isAdmin,
            status: true,
            completedAt: true,
            missedAt: true,
            rescheduledFromId: true,
            createdAt: true,
            employee: { select: { id: true, user: { select: { fullName: true } } } },
          },
        },
        assignments: {
          orderBy: { assignedAt: 'desc' },
          include: {
            fromEmployee: { select: { id: true, user: { select: { fullName: true } } } },
            toEmployee: { select: { id: true, user: { select: { fullName: true } } } },
            assignedBy: { select: { fullName: true, role: true } },
          },
        },
      },
    });

    if (!customer) throw new AppError(404, 'Customer not found.');
    if (!isAdmin && customer.assignedEmployeeId !== req.user!.employeeId) {
      throw new AppError(403, 'You are not authorized to view this customer.');
    }

    res.json({
      customer: isAdmin ? { ...customer, additionalNotes: null } : customer,
      notesRedactedForAdmin: isAdmin,
    });
  } catch (err) {
    next(err);
  }
});

router.post('/', validateBody(createCustomerSchema), async (req: Request, res: Response, next: NextFunction) => {
  try {
    const primaryMobile = normalizeMobile(req.body.primaryMobile);
    if (!isValidMobile(primaryMobile)) {
      throw new AppError(400, 'Please enter a valid 10 to 15 digit primary mobile number.');
    }

    let altMobile: string | null = null;
    if (req.body.altMobile) {
      altMobile = normalizeMobile(req.body.altMobile);
      if (!isValidMobile(altMobile)) {
        throw new AppError(400, 'Alternative mobile number is invalid.');
      }
    }

    const existingDup = await prisma.customer.findUnique({
      where: { primaryMobile: primaryMobile! },
      select: { id: true, customerCode: true, fullName: true },
    });
    if (existingDup) {
      throw new AppError(
        409,
        `Duplicate mobile number: ${primaryMobile} already belongs to ${existingDup.fullName} (${existingDup.customerCode}).`
      );
    }

    const { amount: budgetAmount, label: budgetLabel } = parseBudgetAmount(req.body.budget);

    let targetEmployeeId: string | null = null;
    let assignMethod: AssignmentMethod = AssignmentMethod.MANUAL;

    if (req.user!.role === UserRole.EMPLOYEE) {
      if (!req.user!.employeeId) throw new AppError(403, 'Employee profile missing.');
      targetEmployeeId = req.user!.employeeId;
    } else if (req.body.autoAssign) {
      const picked = await pickBalancedEmployee();
      targetEmployeeId = picked?.id ?? null;
      assignMethod = AssignmentMethod.AUTO;
    } else if (req.body.assignedEmployeeId) {
      const emp = await prisma.employee.findUnique({ where: { id: req.body.assignedEmployeeId } });
      if (!emp || !emp.isActive) throw new AppError(400, 'Selected employee is invalid or inactive.');
      targetEmployeeId = emp.id;
    }

    let nextFollowUpDate: Date | null = null;
    const nextFollowUpTime: string | null = req.body.nextFollowUpTime || null;
    if (req.body.nextFollowUpDate) {
      nextFollowUpDate = combineDateAndTime(req.body.nextFollowUpDate, nextFollowUpTime || '10:00');
    }

    const customer = await prisma.$transaction(async (tx) => {
      const customerCode = await generateNextCustomerCode(tx);

      const created = await tx.customer.create({
        data: {
          customerCode,
          fullName: req.body.fullName,
          primaryMobile: primaryMobile!,
          altMobile,
          interestedPropertyType: req.body.interestedPropertyType || null,
          propertyLocation: req.body.propertyLocation || null,
          budgetAmount,
          budgetLabel,
          requirements: req.body.requirements || null,
          assignedEmployeeId: targetEmployeeId,
          createdByUserId: req.user!.id,
          priority: req.body.priority || CustomerPriority.MEDIUM,
          status: req.body.status || CustomerStatus.NEW,
          nextFollowUpDate,
          nextFollowUpTime: nextFollowUpDate ? nextFollowUpTime || '10:00' : null,
          additionalNotes: req.body.additionalNotes || null,
        },
        include: {
          assignedEmployee: {
            select: { id: true, userId: true, employeeCode: true, user: { select: { fullName: true } } },
          },
        },
      });

      if (targetEmployeeId) {
        await tx.customerAssignment.create({
          data: {
            customerId: created.id,
            toEmployeeId: targetEmployeeId,
            assignedByUserId: req.user!.id,
            method: assignMethod,
            reason: assignMethod === AssignmentMethod.AUTO ? 'Auto-assigned on creation' : 'Initial assignment on creation',
          },
        });
        if (assignMethod === AssignmentMethod.AUTO) {
          await tx.employee.update({ where: { id: targetEmployeeId }, data: { lastAutoAssignedAt: new Date() } });
        }
        if (req.user!.role === UserRole.ADMIN && created.assignedEmployee) {
          await tx.notification.create({
            data: {
              userId: created.assignedEmployee.userId,
              type: NotificationType.CUSTOMER_ASSIGNED,
              title: 'New Customer Assigned',
              message: `${created.fullName} (${created.customerCode}) was assigned to you.`,
              linkUrl: `/customers/${created.id}`,
              entityType: 'CUSTOMER',
              entityId: created.id,
            },
          });
        }
      }

      // Automatically create a Reminder when follow-up date is provided on creation
      if (nextFollowUpDate && targetEmployeeId) {
        await tx.reminder.create({
          data: {
            customerId: created.id,
            employeeId: targetEmployeeId,
            scheduledAt: nextFollowUpDate,
            scheduledDate: req.body.nextFollowUpDate!,
            scheduledTime: nextFollowUpTime || '10:00',
            reason: 'Initial follow-up call',
            notes: req.body.requirements || null,
          },
        });
      }

      return created;
    });

    res.status(201).json({ message: 'Customer created successfully.', customer });
  } catch (err) {
    next(err);
  }
});

router.patch('/:id', validateBody(updateCustomerSchema), async (req: Request, res: Response, next: NextFunction) => {
  try {
    const existing = await prisma.customer.findUnique({ where: { id: req.params.id } });
    if (!existing) throw new AppError(404, 'Customer not found.');

    if (req.user!.role !== UserRole.ADMIN && existing.assignedEmployeeId !== req.user!.employeeId) {
      throw new AppError(403, 'You are not authorized to edit this customer.');
    }

    const data: Prisma.CustomerUpdateInput = {};

    if (req.body.fullName !== undefined) data.fullName = req.body.fullName;
    if (req.body.primaryMobile !== undefined) {
      const norm = normalizeMobile(req.body.primaryMobile);
      if (!isValidMobile(norm)) throw new AppError(400, 'Primary mobile number is invalid.');
      if (norm !== existing.primaryMobile) {
        const dup = await prisma.customer.findUnique({ where: { primaryMobile: norm! } });
        if (dup) throw new AppError(409, `Duplicate mobile number: already assigned to ${dup.fullName} (${dup.customerCode}).`);
      }
      data.primaryMobile = norm!;
    }
    if (req.body.altMobile !== undefined) {
      if (!req.body.altMobile) {
        data.altMobile = null;
      } else {
        const norm = normalizeMobile(req.body.altMobile);
        if (!isValidMobile(norm)) throw new AppError(400, 'Alternative mobile number is invalid.');
        data.altMobile = norm;
      }
    }
    if (req.body.interestedPropertyType !== undefined) data.interestedPropertyType = req.body.interestedPropertyType || null;
    if (req.body.propertyLocation !== undefined) data.propertyLocation = req.body.propertyLocation || null;
    if (req.body.budget !== undefined) {
      const { amount, label } = parseBudgetAmount(req.body.budget);
      data.budgetAmount = amount;
      data.budgetLabel = label;
    }
    if (req.body.requirements !== undefined) data.requirements = req.body.requirements || null;
    if (req.body.priority !== undefined) data.priority = req.body.priority;
    if (req.body.status !== undefined) data.status = req.body.status;
    if (req.body.additionalNotes !== undefined && req.user!.role !== UserRole.ADMIN) {
      data.additionalNotes = req.body.additionalNotes || null;
    }
    if (req.body.nextFollowUpDate !== undefined) {
      if (!req.body.nextFollowUpDate) {
        data.nextFollowUpDate = null;
        data.nextFollowUpTime = null;
      } else {
        const t = req.body.nextFollowUpTime || existing.nextFollowUpTime || '10:00';
        data.nextFollowUpDate = combineDateAndTime(req.body.nextFollowUpDate, t);
        data.nextFollowUpTime = t;
      }
    } else if (req.body.nextFollowUpTime !== undefined) {
      data.nextFollowUpTime = req.body.nextFollowUpTime || null;
    }

    const updated = await prisma.customer.update({
      where: { id: existing.id },
      data,
      include: {
        assignedEmployee: {
          select: { id: true, employeeCode: true, user: { select: { fullName: true } } },
        },
      },
    });

    res.json({ message: 'Customer updated successfully.', customer: updated });
  } catch (err) {
    next(err);
  }
});

router.post('/:id/reassign', validateBody(reassignSchema), async (req: Request, res: Response, next: NextFunction) => {
  try {
    if (req.user!.role !== UserRole.ADMIN) {
      throw new AppError(403, 'Only Admin can reassign customers.');
    }
    const result = await assignCustomerToEmployee({
      customerId: req.params.id,
      toEmployeeId: req.body.toEmployeeId,
      assignedByUserId: req.user!.id,
      method: AssignmentMethod.MANUAL,
      reason: req.body.reason,
    });
    res.json({ message: 'Customer reassigned successfully.', ...result });
  } catch (err) {
    next(err);
  }
});

router.delete('/:id', async (req: Request, res: Response, next: NextFunction) => {
  try {
    const existing = await prisma.customer.findUnique({ where: { id: req.params.id } });
    if (!existing) throw new AppError(404, 'Customer not found.');
    if (req.user!.role !== UserRole.ADMIN && existing.assignedEmployeeId !== req.user!.employeeId) {
      throw new AppError(403, 'You are not authorized to delete this customer.');
    }

    await prisma.customer.delete({ where: { id: existing.id } });
    res.json({ message: `Customer ${existing.customerCode} deleted successfully.` });
  } catch (err) {
    next(err);
  }
});

export default router;
