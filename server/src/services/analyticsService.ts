import { CallStatus, CustomerStatus, RegistrationStatus, ReminderStatus } from '@prisma/client';
import { prisma } from '../config/prisma';
import { endOfDay, getTodayDateString, startOfDay } from '../utils/dates';

export async function getAdminOverview() {
  const todayStr = getTodayDateString();
  const todayStart = startOfDay();
  const todayEnd = endOfDay();

  const [
    totalEmployees,
    activeEmployees,
    pendingRegistrations,
    totalCustomers,
    unassignedCustomers,
    totalCalls,
    todayCalls,
    completedFollowUps,
    pendingFollowUps,
    overdueFollowUps,
    todayFollowUps,
    customerStatusGroups,
    callStatusGroups,
  ] = await Promise.all([
    prisma.employee.count(),
    prisma.employee.count({ where: { isActive: true, user: { isActive: true } } }),
    prisma.employeeRegistration.count({ where: { status: RegistrationStatus.PENDING } }),
    prisma.customer.count(),
    prisma.customer.count({ where: { assignedEmployeeId: null } }),
    prisma.callHistory.count(),
    prisma.callHistory.count({ where: { callDate: { gte: todayStart, lte: todayEnd } } }),
    prisma.reminder.count({ where: { status: ReminderStatus.COMPLETED } }),
    prisma.reminder.count({ where: { status: ReminderStatus.PENDING } }),
    prisma.reminder.count({ where: { status: { in: [ReminderStatus.OVERDUE, ReminderStatus.MISSED] } } }),
    prisma.reminder.count({ where: { scheduledDate: todayStr, status: { in: [ReminderStatus.PENDING, ReminderStatus.OVERDUE] } } }),
    prisma.customer.groupBy({ by: ['status'], _count: { id: true } }),
    prisma.callHistory.groupBy({ by: ['callStatus'], _count: { id: true } }),
  ]);

  const statusMap: Record<string, number> = {};
  for (const g of customerStatusGroups) statusMap[g.status] = g._count.id;

  const buyCount = statusMap[CustomerStatus.BUY] || 0;
  const convertedCount = statusMap[CustomerStatus.CONVERTED] || 0;
  const holdCount = statusMap[CustomerStatus.HOLD] || 0;
  const conversionRate = totalCustomers > 0
    ? Number((((buyCount + convertedCount) / totalCustomers) * 100).toFixed(1))
    : 0;

  const callBreakdown: Record<string, number> = {};
  for (const g of callStatusGroups) callBreakdown[g.callStatus] = g._count.id;

  return {
    metrics: {
      totalEmployees,
      activeEmployees,
      pendingRegistrations,
      totalCustomers,
      unassignedCustomers,
      totalCalls,
      todayCalls,
      completedFollowUps,
      pendingFollowUps,
      overdueFollowUps,
      todayFollowUps,
      buyCustomers: buyCount,
      convertedCustomers: convertedCount,
      holdCustomers: holdCount,
      conversionRate,
    },
    customerStatusBreakdown: Object.entries(statusMap).map(([status, count]) => ({ status, count })),
    callStatusBreakdown: Object.entries(callBreakdown).map(([status, count]) => ({ status, count })),
  };
}

/**
 * Employee-wise performance metrics for Admin.
 * Strictly aggregates counts — never returns individual employee private call notes.
 */
export async function getEmployeePerformanceReport(range: 'daily' | 'weekly' | 'monthly' | 'all' = 'all') {
  let since: Date | undefined;
  const now = new Date();
  if (range === 'daily') since = startOfDay(now);
  else if (range === 'weekly') since = startOfDay(new Date(now.getTime() - 6 * 24 * 60 * 60 * 1000));
  else if (range === 'monthly') since = startOfDay(new Date(now.getTime() - 29 * 24 * 60 * 60 * 1000));

  const employees = await prisma.employee.findMany({
    select: {
      id: true,
      employeeCode: true,
      department: true,
      designation: true,
      isActive: true,
      user: { select: { fullName: true, email: true, phone: true } },
    },
    orderBy: { createdAt: 'asc' },
  });

  const dateCallFilter = since ? { callDate: { gte: since } } : {};
  const dateRemFilter = since ? { scheduledAt: { gte: since } } : {};

  const rows = await Promise.all(
    employees.map(async (emp) => {
      const [
        assignedCustomers,
        buyCustomers,
        convertedCustomers,
        holdCustomers,
        totalCalls,
        completedFollowUps,
        pendingFollowUps,
        overdueFollowUps,
        rescheduledFollowUps,
      ] = await Promise.all([
        prisma.customer.count({ where: { assignedEmployeeId: emp.id } }),
        prisma.customer.count({ where: { assignedEmployeeId: emp.id, status: CustomerStatus.BUY } }),
        prisma.customer.count({ where: { assignedEmployeeId: emp.id, status: CustomerStatus.CONVERTED } }),
        prisma.customer.count({ where: { assignedEmployeeId: emp.id, status: CustomerStatus.HOLD } }),
        prisma.callHistory.count({ where: { employeeId: emp.id, ...dateCallFilter } }),
        prisma.reminder.count({ where: { employeeId: emp.id, status: ReminderStatus.COMPLETED, ...dateRemFilter } }),
        prisma.reminder.count({ where: { employeeId: emp.id, status: ReminderStatus.PENDING, ...dateRemFilter } }),
        prisma.reminder.count({
          where: { employeeId: emp.id, status: { in: [ReminderStatus.OVERDUE, ReminderStatus.MISSED] }, ...dateRemFilter },
        }),
        prisma.reminder.count({ where: { employeeId: emp.id, status: ReminderStatus.RESCHEDULED, ...dateRemFilter } }),
      ]);

      const conversionRate = assignedCustomers > 0
        ? Number((((buyCustomers + convertedCustomers) / assignedCustomers) * 100).toFixed(1))
        : 0;

      return {
        employeeId: emp.id,
        employeeCode: emp.employeeCode,
        fullName: emp.user.fullName,
        email: emp.user.email,
        department: emp.department,
        designation: emp.designation,
        isActive: emp.isActive,
        assignedCustomers,
        totalCalls,
        completedFollowUps,
        pendingFollowUps,
        overdueFollowUps,
        rescheduledFollowUps,
        buyCustomers,
        convertedCustomers,
        holdCustomers,
        conversionRate,
      };
    })
  );

  return rows;
}

export async function getTrendReport(range: 'daily' | 'weekly' | 'monthly' = 'weekly') {
  const days = range === 'daily' ? 1 : range === 'weekly' ? 7 : 30;
  const startDate = startOfDay(new Date(Date.now() - (days - 1) * 24 * 60 * 60 * 1000));

  const [calls, reminders] = await Promise.all([
    prisma.callHistory.findMany({
      where: { callDate: { gte: startDate } },
      select: { callDate: true, callStatus: true },
    }),
    prisma.reminder.findMany({
      where: { scheduledAt: { gte: startDate } },
      select: { scheduledDate: true, status: true },
    }),
  ]);

  const bucket = new Map<string, { date: string; totalCalls: number; buyCalls: number; holdCalls: number; completedFollowUps: number; overdueFollowUps: number }>();
  for (let i = 0; i < days; i++) {
    const d = new Date(startDate.getTime() + i * 24 * 60 * 60 * 1000);
    const key = getTodayDateString(d);
    bucket.set(key, {
      date: key,
      totalCalls: 0,
      buyCalls: 0,
      holdCalls: 0,
      completedFollowUps: 0,
      overdueFollowUps: 0,
    });
  }

  for (const c of calls) {
    const key = getTodayDateString(c.callDate);
    const item = bucket.get(key);
    if (!item) continue;
    item.totalCalls += 1;
    if (c.callStatus === CallStatus.BUY) item.buyCalls += 1;
    if (c.callStatus === CallStatus.HOLD) item.holdCalls += 1;
  }

  for (const r of reminders) {
    const item = bucket.get(r.scheduledDate);
    if (!item) continue;
    if (r.status === ReminderStatus.COMPLETED) item.completedFollowUps += 1;
    if (r.status === ReminderStatus.OVERDUE || r.status === ReminderStatus.MISSED) item.overdueFollowUps += 1;
  }

  return Array.from(bucket.values());
}

export async function getEmployeeDashboard(employeeId: string) {
  const todayStr = getTodayDateString();
  const todayStart = startOfDay();
  const todayEnd = endOfDay();

  const [
    totalCustomers,
    todayCalls,
    completedCalls,
    interestedCustomers,
    pendingReminders,
    overdueReminders,
    todayRemindersList,
    overdueRemindersList,
  ] = await Promise.all([
    prisma.customer.count({ where: { assignedEmployeeId: employeeId } }),
    prisma.callHistory.count({ where: { employeeId, callDate: { gte: todayStart, lte: todayEnd } } }),
    prisma.callHistory.count({ where: { employeeId } }),
    prisma.customer.count({
      where: { assignedEmployeeId: employeeId, status: { in: [CustomerStatus.BUY, CustomerStatus.CONVERTED] } },
    }),
    prisma.reminder.count({ where: { employeeId, status: ReminderStatus.PENDING } }),
    prisma.reminder.count({ where: { employeeId, status: { in: [ReminderStatus.OVERDUE, ReminderStatus.MISSED] } } }),
    prisma.reminder.findMany({
      where: { employeeId, scheduledDate: todayStr },
      include: {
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
      },
      orderBy: [{ scheduledTime: 'asc' }],
    }),
    prisma.reminder.findMany({
      where: { employeeId, status: { in: [ReminderStatus.OVERDUE, ReminderStatus.MISSED] } },
      include: {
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
      },
      orderBy: [{ scheduledAt: 'asc' }],
      take: 15,
    }),
  ]);

  return {
    metrics: {
      totalCustomers,
      todayCalls,
      todayFollowUps: todayRemindersList.length,
      pendingReminders,
      overdueReminders,
      completedCalls,
      interestedCustomers,
    },
    todayFollowUps: todayRemindersList,
    overdueFollowUps: overdueRemindersList,
  };
}
