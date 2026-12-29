import { Router, Request, Response, NextFunction } from 'express';
import { z } from 'zod';
import { Prisma, ReminderStatus, UserRole } from '@prisma/client';
import { prisma } from '../config/prisma';
import { authenticate } from '../middleware/auth';
import { validateBody } from '../middleware/validate';
import { AppError } from '../middleware/errorHandler';
import { combineDateAndTime, getTodayDateString } from '../utils/dates';
import { rescheduleReminder, runReminderSweep } from '../services/reminderService';

const router = Router();
router.use(authenticate);

const createReminderSchema = z.object({
  customerId: z.string().min(1, 'Customer is required.'),
  scheduledDate: z.string().regex(/^\d{4}-\d{2}-\d{2}$/, 'Date must be YYYY-MM-DD.'),
  scheduledTime: z.string().regex(/^\d{2}:\d{2}$/, 'Time must be HH:mm.'),
  reason: z.string().trim().min(2, 'Follow-up reason is required.').max(300),
  notes: z.string().trim().max(1500).optional().nullable(),
});

const rescheduleSchema = z.object({
  newDate: z.string().regex(/^\d{4}-\d{2}-\d{2}$/, 'Date must be YYYY-MM-DD.'),
  newTime: z.string().regex(/^\d{2}:\d{2}$/, 'Time must be HH:mm.'),
  reason: z.string().trim().max(300).optional(),
  notes: z.string().trim().max(1500).optional(),
});

router.get('/', async (req: Request, res: Response, next: NextFunction) => {
  try {
    // Ensure newly overdue statuses are fresh when querying
    await runReminderSweep();

    const isAdmin = req.user!.role === UserRole.ADMIN;
    const view = String(req.query.view || 'all').toLowerCase(); // today|upcoming|pending|completed|overdue|rescheduled|all
    const employeeId = String(req.query.employeeId || '').trim();
    const todayStr = getTodayDateString();

    const where: Prisma.ReminderWhereInput = {};
    if (!isAdmin) {
      where.employeeId = req.user!.employeeId || '__none__';
    } else if (employeeId) {
      where.employeeId = employeeId;
    }

    if (view === 'today') {
      where.scheduledDate = todayStr;
      where.status = { in: [ReminderStatus.PENDING, ReminderStatus.OVERDUE, ReminderStatus.COMPLETED] };
    } else if (view === 'upcoming') {
      where.scheduledDate = { gt: todayStr };
      where.status = ReminderStatus.PENDING;
    } else if (view === 'pending') {
      where.status = ReminderStatus.PENDING;
    } else if (view === 'completed') {
      where.status = ReminderStatus.COMPLETED;
    } else if (view === 'overdue') {
      where.status = { in: [ReminderStatus.OVERDUE, ReminderStatus.MISSED] };
    } else if (view === 'rescheduled') {
      where.status = ReminderStatus.RESCHEDULED;
    }

    const baseScope: Prisma.ReminderWhereInput = !isAdmin
      ? { employeeId: req.user!.employeeId || '__none__' }
      : employeeId
      ? { employeeId }
      : {};

    const [reminders, countsToday, countsUpcoming, countsPending, countsCompleted, countsOverdue] = await Promise.all([
      prisma.reminder.findMany({
        where,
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
          customer: {
            select: {
              id: true,
              customerCode: true,
              fullName: true,
              primaryMobile: true,
              status: true,
              priority: true,
              interestedPropertyType: true,
              propertyLocation: true,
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
        orderBy:
          view === 'completed' || view === 'rescheduled'
            ? [{ updatedAt: 'desc' }]
            : [{ scheduledAt: 'asc' }],
        take: 250,
      }),
      prisma.reminder.count({
        where: { ...baseScope, scheduledDate: todayStr, status: { in: [ReminderStatus.PENDING, ReminderStatus.OVERDUE] } },
      }),
      prisma.reminder.count({
        where: { ...baseScope, scheduledDate: { gt: todayStr }, status: ReminderStatus.PENDING },
      }),
      prisma.reminder.count({ where: { ...baseScope, status: ReminderStatus.PENDING } }),
      prisma.reminder.count({ where: { ...baseScope, status: ReminderStatus.COMPLETED } }),
      prisma.reminder.count({ where: { ...baseScope, status: { in: [ReminderStatus.OVERDUE, ReminderStatus.MISSED] } } }),
    ]);

    res.json({
      reminders,
      counts: {
        today: countsToday,
        upcoming: countsUpcoming,
        pending: countsPending,
        completed: countsCompleted,
        overdue: countsOverdue,
      },
    });
  } catch (err) {
    next(err);
  }
});

router.post('/', validateBody(createReminderSchema), async (req: Request, res: Response, next: NextFunction) => {
  try {
    const isAdmin = req.user!.role === UserRole.ADMIN;
    const customer = await prisma.customer.findUnique({ where: { id: req.body.customerId } });
    if (!customer) throw new AppError(404, 'Customer not found.');
    if (!isAdmin && customer.assignedEmployeeId !== req.user!.employeeId) {
      throw new AppError(403, 'You can only schedule reminders for your assigned customers.');
    }

    const employeeId = req.user!.employeeId || customer.assignedEmployeeId;
    if (!employeeId) throw new AppError(400, 'Please assign an employee to this customer first.');

    const scheduledAt = combineDateAndTime(req.body.scheduledDate, req.body.scheduledTime);

    const reminder = await prisma.$transaction(async (tx) => {
      const created = await tx.reminder.create({
        data: {
          customerId: customer.id,
          employeeId,
          scheduledAt,
          scheduledDate: req.body.scheduledDate,
          scheduledTime: req.body.scheduledTime,
          reason: req.body.reason,
          notes: req.body.notes || null,
          status: ReminderStatus.PENDING,
        },
        include: {
          customer: {
            select: { id: true, customerCode: true, fullName: true, primaryMobile: true, status: true, priority: true },
          },
          employee: {
            select: { id: true, employeeCode: true, user: { select: { fullName: true } } },
          },
        },
      });

      await tx.customer.update({
        where: { id: customer.id },
        data: {
          nextFollowUpDate: scheduledAt,
          nextFollowUpTime: req.body.scheduledTime,
        },
      });

      return created;
    });

    res.status(201).json({ message: 'Follow-up reminder scheduled.', reminder });
  } catch (err) {
    next(err);
  }
});

router.post('/:id/complete', async (req: Request, res: Response, next: NextFunction) => {
  try {
    const isAdmin = req.user!.role === UserRole.ADMIN;
    const existing = await prisma.reminder.findUnique({ where: { id: req.params.id } });
    if (!existing) throw new AppError(404, 'Reminder not found.');
    if (!isAdmin && existing.employeeId !== req.user!.employeeId) {
      throw new AppError(403, 'You can only complete your own reminders.');
    }

    const updated = await prisma.reminder.update({
      where: { id: existing.id },
      data: {
        status: ReminderStatus.COMPLETED,
        completedAt: new Date(),
      },
    });

    res.json({ message: 'Reminder marked as completed.', reminder: updated });
  } catch (err) {
    next(err);
  }
});

router.post('/:id/reschedule', validateBody(rescheduleSchema), async (req: Request, res: Response, next: NextFunction) => {
  try {
    const newReminder = await rescheduleReminder({
      reminderId: req.params.id,
      newDate: req.body.newDate,
      newTime: req.body.newTime,
      reason: req.body.reason,
      notes: req.body.notes,
      actorEmployeeId: req.user!.employeeId,
      isAdmin: req.user!.role === UserRole.ADMIN,
    });

    res.json({
      message: 'Reminder rescheduled. Previous reminder preserved in history.',
      reminder: newReminder,
    });
  } catch (err) {
    next(err);
  }
});

export default router;
