import { Router, Request, Response, NextFunction } from 'express';
import { z } from 'zod';
import { CallDirection, CallSource, CallStatus, CustomerStatus, Prisma, ReminderStatus, UserRole } from '@prisma/client';
import { prisma } from '../config/prisma';
import { env } from '../config/env';
import { authenticate } from '../middleware/auth';
import { validateBody } from '../middleware/validate';
import { AppError } from '../middleware/errorHandler';
import { combineDateAndTime, endOfDay, getTimeString, getTodayDateString, startOfDay } from '../utils/dates';
import { normalizeMobile } from '../utils/phone';

const router = Router();

const createCallSchema = z.object({
  customerId: z.string().min(1, 'Customer is required.'),
  callDate: z.string().optional(),
  callTime: z.string().optional(),
  callDurationSeconds: z.number().int().min(0).max(86400).optional().nullable(),
  callDirection: z.nativeEnum(CallDirection).default(CallDirection.OUTBOUND),
  callStatus: z.nativeEnum(CallStatus),
  callNotes: z.string().trim().max(2000).optional().nullable(),
  // Optional next follow-up reminder scheduled during call logging
  nextFollowUpDate: z.string().trim().optional().nullable(),
  nextFollowUpTime: z.string().trim().optional().nullable(),
  nextFollowUpReason: z.string().trim().max(300).optional().nullable(),
  // Optional reminder being completed by this call
  completeReminderId: z.string().optional().nullable(),
});

/**
 * Compatible Telephony Webhook endpoint (for external PBX / telephony apps).
 * Protected by x-telephony-secret header. Returns 503 clearly if not configured.
 */
router.post('/telephony-webhook', async (req: Request, res: Response, next: NextFunction) => {
  try {
    if (!env.telephonyWebhookSecret) {
      res.status(503).json({
        message: 'Telephony webhook integration is not configured. Set TELEPHONY_WEBHOOK_SECRET in server environment.',
      });
      return;
    }

    const secret = String(req.headers['x-telephony-secret'] || '');
    if (secret !== env.telephonyWebhookSecret) {
      res.status(401).json({ message: 'Invalid telephony webhook secret.' });
      return;
    }

    const schema = z.object({
      externalCallId: z.string().min(1),
      customerMobile: z.string().min(10),
      employeeCode: z.string().optional(),
      callDirection: z.nativeEnum(CallDirection).default(CallDirection.OUTBOUND),
      callDurationSeconds: z.number().int().min(0).optional(),
      callStatus: z.nativeEnum(CallStatus).default(CallStatus.CALLBACK_REQUESTED),
      startedAt: z.string().optional(),
    });
    const parsed = schema.safeParse(req.body);
    if (!parsed.success) throw new AppError(400, 'Invalid telephony payload.');

    const norm = normalizeMobile(parsed.data.customerMobile);
    if (!norm) throw new AppError(400, 'Invalid customer mobile number.');

    const customer = await prisma.customer.findUnique({ where: { primaryMobile: norm } });
    if (!customer) throw new AppError(404, 'No matching customer found for this phone number.');

    let employeeId = customer.assignedEmployeeId;
    if (parsed.data.employeeCode) {
      const emp = await prisma.employee.findUnique({ where: { employeeCode: parsed.data.employeeCode } });
      if (emp) employeeId = emp.id;
    }
    if (!employeeId) throw new AppError(400, 'No employee assigned to record this call.');

    const callDt = parsed.data.startedAt ? new Date(parsed.data.startedAt) : new Date();
    const record = await prisma.callHistory.create({
      data: {
        customerId: customer.id,
        employeeId,
        callDate: callDt,
        callTime: getTimeString(callDt),
        callDurationSeconds: parsed.data.callDurationSeconds ?? null,
        callDirection: parsed.data.callDirection,
        callStatus: parsed.data.callStatus,
        source: CallSource.TELEPHONY_WEBHOOK,
        externalCallId: parsed.data.externalCallId,
      },
    });

    await prisma.customer.update({
      where: { id: customer.id },
      data: { lastContactDate: callDt },
    });

    res.status(201).json({ message: 'Telephony call record stored.', call: record });
  } catch (err) {
    next(err);
  }
});

router.use(authenticate);

router.get('/', async (req: Request, res: Response, next: NextFunction) => {
  try {
    const isAdmin = req.user!.role === UserRole.ADMIN;
    const page = Math.max(1, parseInt(String(req.query.page || '1'), 10));
    const limit = Math.min(100, Math.max(5, parseInt(String(req.query.limit || '20'), 10)));
    const status = String(req.query.status || '').trim().toUpperCase();
    const search = String(req.query.search || '').trim();
    const dateFilter = String(req.query.date || '').trim();
    const employeeId = String(req.query.employeeId || '').trim();

    const where: Prisma.CallHistoryWhereInput = {};
    if (!isAdmin) {
      where.employeeId = req.user!.employeeId || '__none__';
    } else if (employeeId) {
      where.employeeId = employeeId;
    }

    if (status && Object.values(CallStatus).includes(status as CallStatus)) {
      where.callStatus = status as CallStatus;
    }
    if (dateFilter === 'today') {
      where.callDate = { gte: startOfDay(), lte: endOfDay() };
    } else if (/^\d{4}-\d{2}-\d{2}$/.test(dateFilter)) {
      const d = new Date(`${dateFilter}T00:00:00`);
      where.callDate = { gte: startOfDay(d), lte: endOfDay(d) };
    }
    if (search) {
      where.customer = {
        OR: [
          { fullName: { contains: search, mode: 'insensitive' } },
          { primaryMobile: { contains: search.replace(/\D/g, '') || search } },
          { customerCode: { contains: search, mode: 'insensitive' } },
        ],
      };
    }

    const [total, calls] = await Promise.all([
      prisma.callHistory.count({ where }),
      prisma.callHistory.findMany({
        where,
        select: {
          id: true,
          callDate: true,
          callTime: true,
          callDurationSeconds: true,
          callDirection: true,
          callStatus: true,
          // Strictly omit employee call notes when Admin accesses reports
          callNotes: !isAdmin,
          source: true,
          createdAt: true,
          customer: {
            select: {
              id: true,
              customerCode: true,
              fullName: true,
              primaryMobile: true,
              priority: true,
              status: true,
            },
          },
          employee: {
            select: {
              id: true,
              employeeCode: true,
              user: { select: { fullName: true } },
            },
          },
        },
        orderBy: [{ callDate: 'desc' }, { createdAt: 'desc' }],
        skip: (page - 1) * limit,
        take: limit,
      }),
    ]);

    res.json({
      calls,
      notesRedactedForAdmin: isAdmin,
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

router.post('/', validateBody(createCallSchema), async (req: Request, res: Response, next: NextFunction) => {
  try {
    const isAdmin = req.user!.role === UserRole.ADMIN;
    const customer = await prisma.customer.findUnique({ where: { id: req.body.customerId } });
    if (!customer) throw new AppError(404, 'Customer not found.');

    if (!isAdmin && customer.assignedEmployeeId !== req.user!.employeeId) {
      throw new AppError(403, 'You can only log calls for your assigned customers.');
    }

    const employeeId = req.user!.employeeId || customer.assignedEmployeeId;
    if (!employeeId) {
      throw new AppError(400, 'Assign an employee to this customer before logging calls.');
    }

    const now = new Date();
    const callDateStr = req.body.callDate || getTodayDateString(now);
    const callTimeStr = req.body.callTime || getTimeString(now);
    const callDate = combineDateAndTime(callDateStr, callTimeStr);

    const statusMap: Record<CallStatus, CustomerStatus> = {
      [CallStatus.BUY]: CustomerStatus.BUY,
      [CallStatus.HOLD]: CustomerStatus.HOLD,
      [CallStatus.NOT_INTERESTED]: CustomerStatus.NOT_INTERESTED,
      [CallStatus.NO_RESPONSE]: CustomerStatus.NO_RESPONSE,
      [CallStatus.CALLBACK_REQUESTED]: CustomerStatus.CALLBACK_REQUESTED,
    };

    const result = await prisma.$transaction(async (tx) => {
      const call = await tx.callHistory.create({
        data: {
          customerId: customer.id,
          employeeId,
          callDate,
          callTime: callTimeStr,
          callDurationSeconds: req.body.callDurationSeconds ?? null,
          callDirection: req.body.callDirection,
          callStatus: req.body.callStatus,
          callNotes: req.body.callNotes || null,
          source: CallSource.MANUAL,
        },
        include: {
          customer: { select: { id: true, customerCode: true, fullName: true, primaryMobile: true } },
          employee: { select: { id: true, employeeCode: true, user: { select: { fullName: true } } } },
        },
      });

      // Mark linked reminder completed if specified
      if (req.body.completeReminderId) {
        await tx.reminder.updateMany({
          where: {
            id: req.body.completeReminderId,
            customerId: customer.id,
            status: { in: [ReminderStatus.PENDING, ReminderStatus.OVERDUE] },
          },
          data: {
            status: ReminderStatus.COMPLETED,
            completedAt: now,
          },
        });
      }

      // Optionally schedule next follow-up reminder
      let nextReminder = null;
      const updateCustomerData: Prisma.CustomerUpdateInput = {
        lastContactDate: callDate,
        status: customer.status === CustomerStatus.CONVERTED ? CustomerStatus.CONVERTED : statusMap[req.body.callStatus as CallStatus],
      };

      if (req.body.nextFollowUpDate) {
        const nextTime = req.body.nextFollowUpTime || '10:00';
        const nextAt = combineDateAndTime(req.body.nextFollowUpDate, nextTime);
        nextReminder = await tx.reminder.create({
          data: {
            customerId: customer.id,
            employeeId,
            scheduledAt: nextAt,
            scheduledDate: req.body.nextFollowUpDate,
            scheduledTime: nextTime,
            reason: req.body.nextFollowUpReason || `Follow-up after ${req.body.callStatus.replace(/_/g, ' ')}`,
            notes: req.body.callNotes || null,
            status: ReminderStatus.PENDING,
          },
        });
        updateCustomerData.nextFollowUpDate = nextAt;
        updateCustomerData.nextFollowUpTime = nextTime;
      }

      await tx.customer.update({
        where: { id: customer.id },
        data: updateCustomerData,
      });

      return { call, nextReminder };
    });

    res.status(201).json({
      message: result.nextReminder
        ? 'Call recorded and next follow-up reminder scheduled.'
        : 'Call recorded successfully.',
      ...result,
    });
  } catch (err) {
    next(err);
  }
});

router.patch('/:id', async (req: Request, res: Response, next: NextFunction) => {
  try {
    const schema = z.object({
      callStatus: z.nativeEnum(CallStatus).optional(),
      callNotes: z.string().trim().max(2000).optional().nullable(),
      callDurationSeconds: z.number().int().min(0).max(86400).optional().nullable(),
    });
    const parsed = schema.safeParse(req.body);
    if (!parsed.success) throw new AppError(400, 'Invalid update payload.');

    const existing = await prisma.callHistory.findUnique({ where: { id: req.params.id } });
    if (!existing) throw new AppError(404, 'Call record not found.');

    if (req.user!.role !== UserRole.ADMIN && existing.employeeId !== req.user!.employeeId) {
      throw new AppError(403, 'You can only update your own call records.');
    }

    const updated = await prisma.callHistory.update({
      where: { id: existing.id },
      data: {
        ...(parsed.data.callStatus ? { callStatus: parsed.data.callStatus } : {}),
        ...(parsed.data.callDurationSeconds !== undefined ? { callDurationSeconds: parsed.data.callDurationSeconds } : {}),
        ...(parsed.data.callNotes !== undefined && req.user!.role !== UserRole.ADMIN ? { callNotes: parsed.data.callNotes } : {}),
      },
    });

    res.json({ message: 'Call record updated.', call: updated });
  } catch (err) {
    next(err);
  }
});

export default router;
