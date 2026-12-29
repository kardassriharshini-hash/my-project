import { Router, Request, Response, NextFunction } from 'express';
import { Prisma, UserRole } from '@prisma/client';
import { prisma } from '../config/prisma';
import { authenticate } from '../middleware/auth';
import { runReminderSweep } from '../services/reminderService';

const router = Router();
router.use(authenticate);

router.get('/', async (req: Request, res: Response, next: NextFunction) => {
  try {
    await runReminderSweep();
    const isAdmin = req.user!.role === UserRole.ADMIN;
    const now = new Date();
    const monthParam = String(req.query.month || `${now.getFullYear()}-${String(now.getMonth() + 1).padStart(2, '0')}`);
    const match = monthParam.match(/^(\d{4})-(\d{2})$/);
    const year = match ? parseInt(match[1], 10) : now.getFullYear();
    const month = match ? parseInt(match[2], 10) : now.getMonth() + 1;
    const prefix = `${year}-${String(month).padStart(2, '0')}`;
    const employeeId = String(req.query.employeeId || '').trim();

    const where: Prisma.ReminderWhereInput = {
      scheduledDate: { startsWith: prefix },
    };
    if (!isAdmin) {
      where.employeeId = req.user!.employeeId || '__none__';
    } else if (employeeId) {
      where.employeeId = employeeId;
    }

    const reminders = await prisma.reminder.findMany({
      where,
      select: {
        id: true,
        scheduledDate: true,
        scheduledTime: true,
        reason: true,
        notes: !isAdmin,
        status: true,
        customer: {
          select: {
            id: true,
            customerCode: true,
            fullName: true,
            primaryMobile: true,
            status: true,
            priority: true,
          },
        },
        employee: {
          select: {
            id: true,
            user: { select: { fullName: true } },
          },
        },
      },
      orderBy: [{ scheduledDate: 'asc' }, { scheduledTime: 'asc' }],
    });

    res.json({ month: prefix, reminders });
  } catch (err) {
    next(err);
  }
});

export default router;
