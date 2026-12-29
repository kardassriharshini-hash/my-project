import { NotificationType, ReminderStatus } from '@prisma/client';
import { prisma } from '../config/prisma';
import { combineDateAndTime } from '../utils/dates';
import { AppError } from '../middleware/errorHandler';

let sweepRunning = false;

/**
 * Evaluates PENDING reminders against current time:
 * 1. Marks past-due PENDING reminders as OVERDUE (never deletes or overwrites history).
 * 2. Sends approaching (<=15m) notifications.
 * 3. Sends due (<=2m / reached) notifications.
 * 4. Sends overdue notifications.
 */
export async function runReminderSweep(): Promise<{ markedOverdue: number; approachingNotified: number; dueNotified: number }> {
  if (sweepRunning) {
    return { markedOverdue: 0, approachingNotified: 0, dueNotified: 0 };
  }
  sweepRunning = true;
  try {
    const now = new Date();
    const soonWindow = new Date(now.getTime() + 15 * 60 * 1000);
    const dueGraceWindow = new Date(now.getTime() - 2 * 60 * 1000); // 2 min window to mark overdue

    let markedOverdue = 0;
    let approachingNotified = 0;
    let dueNotified = 0;

    // 1. Overdue reminders (scheduledAt < now - 2 min grace)
    const overdueList = await prisma.reminder.findMany({
      where: {
        status: ReminderStatus.PENDING,
        scheduledAt: { lt: dueGraceWindow },
      },
      include: {
        customer: { select: { id: true, fullName: true, primaryMobile: true } },
        employee: { select: { id: true, userId: true } },
      },
      take: 500,
    });

    for (const r of overdueList) {
      await prisma.reminder.update({
        where: { id: r.id },
        data: {
          status: ReminderStatus.OVERDUE,
          missedAt: r.missedAt ?? now,
          notifiedOverdueAt: r.notifiedOverdueAt ?? now,
        },
      });
      if (!r.notifiedOverdueAt) {
        await prisma.notification.create({
          data: {
            userId: r.employee.userId,
            type: NotificationType.REMINDER_OVERDUE,
            title: `Overdue Follow-up: ${r.customer.fullName}`,
            message: `Follow-up scheduled for ${r.scheduledDate} at ${r.scheduledTime} is overdue (${r.reason}).`,
            linkUrl: `/customers/${r.customer.id}`,
            entityType: 'REMINDER',
            entityId: r.id,
          },
        });
      }
      markedOverdue += 1;
    }

    // 2. Due right now (between dueGraceWindow and now)
    const dueNow = await prisma.reminder.findMany({
      where: {
        status: ReminderStatus.PENDING,
        scheduledAt: { gte: dueGraceWindow, lte: now },
        notifiedDueAt: null,
      },
      include: {
        customer: { select: { id: true, fullName: true, primaryMobile: true } },
        employee: { select: { id: true, userId: true } },
      },
      take: 200,
    });

    for (const r of dueNow) {
      await prisma.reminder.update({
        where: { id: r.id },
        data: { notifiedDueAt: now },
      });
      await prisma.notification.create({
        data: {
          userId: r.employee.userId,
          type: NotificationType.REMINDER_DUE,
          title: `Call Due Now: ${r.customer.fullName}`,
          message: `Scheduled call at ${r.scheduledTime} (${r.customer.primaryMobile}) — ${r.reason}`,
          linkUrl: `/customers/${r.customer.id}`,
          entityType: 'REMINDER',
          entityId: r.id,
        },
      });
      dueNotified += 1;
    }

    // 3. Approaching within next 15 minutes
    const approaching = await prisma.reminder.findMany({
      where: {
        status: ReminderStatus.PENDING,
        scheduledAt: { gt: now, lte: soonWindow },
        notifiedApproachingAt: null,
      },
      include: {
        customer: { select: { id: true, fullName: true, primaryMobile: true } },
        employee: { select: { id: true, userId: true } },
      },
      take: 200,
    });

    for (const r of approaching) {
      const minsLeft = Math.max(1, Math.round((r.scheduledAt.getTime() - now.getTime()) / 60000));
      await prisma.reminder.update({
        where: { id: r.id },
        data: { notifiedApproachingAt: now },
      });
      await prisma.notification.create({
        data: {
          userId: r.employee.userId,
          type: NotificationType.REMINDER_APPROACHING,
          title: `Upcoming Call in ${minsLeft} min`,
          message: `${r.customer.fullName} (${r.customer.primaryMobile}) at ${r.scheduledTime} — ${r.reason}`,
          linkUrl: `/customers/${r.customer.id}`,
          entityType: 'REMINDER',
          entityId: r.id,
        },
      });
      approachingNotified += 1;
    }

    return { markedOverdue, approachingNotified, dueNotified };
  } catch (err) {
    console.error('[ReminderSweep] Error:', err);
    return { markedOverdue: 0, approachingNotified: 0, dueNotified: 0 };
  } finally {
    sweepRunning = false;
  }
}

export async function rescheduleReminder(params: {
  reminderId: string;
  newDate: string;
  newTime: string;
  reason?: string;
  notes?: string;
  actorEmployeeId: string | null;
  isAdmin: boolean;
}) {
  return prisma.$transaction(async (tx) => {
    const existing = await tx.reminder.findUnique({
      where: { id: params.reminderId },
      include: { customer: { select: { id: true, fullName: true } } },
    });
    if (!existing) throw new AppError(404, 'Reminder not found.');
    if (!params.isAdmin && existing.employeeId !== params.actorEmployeeId) {
      throw new AppError(403, 'You can only reschedule your own reminders.');
    }

    const scheduledAt = combineDateAndTime(params.newDate, params.newTime);

    // Preserve previous reminder record in history as RESCHEDULED
    await tx.reminder.update({
      where: { id: existing.id },
      data: {
        status: ReminderStatus.RESCHEDULED,
      },
    });

    const newReminder = await tx.reminder.create({
      data: {
        customerId: existing.customerId,
        employeeId: existing.employeeId,
        scheduledAt,
        scheduledDate: params.newDate,
        scheduledTime: params.newTime,
        reason: params.reason?.trim() || existing.reason,
        notes: params.notes !== undefined ? params.notes.trim() || null : existing.notes,
        status: ReminderStatus.PENDING,
        rescheduledFromId: existing.id,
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

    // Update customer's next follow-up snapshot
    await tx.customer.update({
      where: { id: existing.customerId },
      data: {
        nextFollowUpDate: scheduledAt,
        nextFollowUpTime: params.newTime,
      },
    });

    return newReminder;
  });
}

let sweepInterval: NodeJS.Timeout | null = null;

export function startReminderScheduler() {
  if (sweepInterval) return;
  // Run immediately once on boot (non-blocking) and then every 60 seconds
  setTimeout(() => {
    void runReminderSweep();
  }, 5000);
  sweepInterval = setInterval(() => {
    void runReminderSweep();
  }, 60 * 1000);
}

export function stopReminderScheduler() {
  if (sweepInterval) {
    clearInterval(sweepInterval);
    sweepInterval = null;
  }
}
