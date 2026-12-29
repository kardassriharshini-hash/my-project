import { AssignmentMethod, CustomerStatus, NotificationType, Prisma, PrismaClient } from '@prisma/client';
import { prisma } from '../config/prisma';
import { AppError } from '../middleware/errorHandler';

type DbClient = PrismaClient | Prisma.TransactionClient;

const CLOSED_STATUSES: CustomerStatus[] = [CustomerStatus.CONVERTED, CustomerStatus.NOT_INTERESTED];

/**
 * Picks the active employee with the lowest open customer workload.
 * Ties are broken by least-recently auto-assigned timestamp.
 */
export async function pickBalancedEmployee(db: DbClient = prisma): Promise<{ id: string; userId: string; fullName: string } | null> {
  const employees = await db.employee.findMany({
    where: {
      isActive: true,
      user: { isActive: true },
    },
    select: {
      id: true,
      userId: true,
      lastAutoAssignedAt: true,
      user: { select: { fullName: true } },
      _count: {
        select: {
          customers: {
            where: {
              status: { notIn: CLOSED_STATUSES },
            },
          },
        },
      },
    },
  });

  if (employees.length === 0) return null;

  employees.sort((a, b) => {
    const loadDiff = a._count.customers - b._count.customers;
    if (loadDiff !== 0) return loadDiff;
    const aTime = a.lastAutoAssignedAt ? a.lastAutoAssignedAt.getTime() : 0;
    const bTime = b.lastAutoAssignedAt ? b.lastAutoAssignedAt.getTime() : 0;
    return aTime - bTime;
  });

  const chosen = employees[0];
  return { id: chosen.id, userId: chosen.userId, fullName: chosen.user.fullName };
}

/**
 * Returns an ordered workload pool for fast bulk round-robin assignment across thousands of records.
 */
export async function getWorkloadPool(db: DbClient = prisma): Promise<Array<{ id: string; userId: string; fullName: string; load: number; lastAssigned: number }>> {
  const employees = await db.employee.findMany({
    where: {
      isActive: true,
      user: { isActive: true },
    },
    select: {
      id: true,
      userId: true,
      lastAutoAssignedAt: true,
      user: { select: { fullName: true } },
      _count: {
        select: {
          customers: {
            where: { status: { notIn: CLOSED_STATUSES } },
          },
        },
      },
    },
  });

  return employees.map((e) => ({
    id: e.id,
    userId: e.userId,
    fullName: e.user.fullName,
    load: e._count.customers,
    lastAssigned: e.lastAutoAssignedAt ? e.lastAutoAssignedAt.getTime() : 0,
  }));
}

export function pickNextFromPool(pool: Array<{ id: string; userId: string; fullName: string; load: number; lastAssigned: number }>, nowMs: number) {
  if (pool.length === 0) return null;
  pool.sort((a, b) => {
    if (a.load !== b.load) return a.load - b.load;
    return a.lastAssigned - b.lastAssigned;
  });
  const chosen = pool[0];
  chosen.load += 1;
  chosen.lastAssigned = nowMs;
  return chosen;
}

export async function assignCustomerToEmployee(params: {
  customerId: string;
  toEmployeeId: string;
  assignedByUserId: string;
  method: AssignmentMethod;
  reason?: string;
}) {
  return prisma.$transaction(async (tx) => {
    const customer = await tx.customer.findUnique({
      where: { id: params.customerId },
      select: { id: true, fullName: true, customerCode: true, assignedEmployeeId: true },
    });
    if (!customer) throw new AppError(404, 'Customer not found.');

    const employee = await tx.employee.findUnique({
      where: { id: params.toEmployeeId },
      select: { id: true, userId: true, isActive: true, user: { select: { fullName: true, isActive: true } } },
    });
    if (!employee || !employee.isActive || !employee.user.isActive) {
      throw new AppError(400, 'Selected employee is not active.');
    }

    const fromEmployeeId = customer.assignedEmployeeId;

    const updated = await tx.customer.update({
      where: { id: customer.id },
      data: { assignedEmployeeId: employee.id },
      include: {
        assignedEmployee: {
          select: { id: true, employeeCode: true, user: { select: { fullName: true, email: true } } },
        },
      },
    });

    if (params.method === AssignmentMethod.AUTO) {
      await tx.employee.update({
        where: { id: employee.id },
        data: { lastAutoAssignedAt: new Date() },
      });
    }

    const history = await tx.customerAssignment.create({
      data: {
        customerId: customer.id,
        fromEmployeeId,
        toEmployeeId: employee.id,
        assignedByUserId: params.assignedByUserId,
        method: params.method,
        reason: params.reason || (params.method === AssignmentMethod.AUTO ? 'Automatic workload distribution' : 'Manual assignment'),
      },
    });

    // Notify newly assigned employee
    if (fromEmployeeId !== employee.id) {
      await tx.notification.create({
        data: {
          userId: employee.userId,
          type: NotificationType.CUSTOMER_ASSIGNED,
          title: 'Customer Assigned',
          message: `${customer.fullName} (${customer.customerCode}) has been assigned to you.`,
          linkUrl: `/customers/${customer.id}`,
          entityType: 'CUSTOMER',
          entityId: customer.id,
        },
      });
    }

    return { customer: updated, assignment: history };
  });
}

export async function autoDistributeCustomers(params: {
  customerIds?: string[];
  assignedByUserId: string;
  onlyUnassigned?: boolean;
}) {
  return prisma.$transaction(async (tx) => {
    const pool = await getWorkloadPool(tx);
    if (pool.length === 0) {
      throw new AppError(400, 'No active employees available for automatic distribution.');
    }

    const where: Prisma.CustomerWhereInput = {};
    if (params.customerIds && params.customerIds.length > 0) {
      where.id = { in: params.customerIds };
    } else if (params.onlyUnassigned !== false) {
      where.assignedEmployeeId = null;
    }

    const customers = await tx.customer.findMany({
      where,
      select: { id: true, fullName: true, customerCode: true, assignedEmployeeId: true },
      orderBy: { createdAt: 'asc' },
    });

    if (customers.length === 0) {
      return { assignedCount: 0, distribution: [] as Array<{ employeeId: string; fullName: string; count: number }> };
    }

    const now = new Date();
    const nowMs = now.getTime();
    const counts = new Map<string, { employeeId: string; fullName: string; userId: string; count: number }>();

    const assignmentRecords: Prisma.CustomerAssignmentCreateManyInput[] = [];

    for (let i = 0; i < customers.length; i++) {
      const cust = customers[i];
      const target = pickNextFromPool(pool, nowMs + i);
      if (!target) break;

      await tx.customer.update({
        where: { id: cust.id },
        data: { assignedEmployeeId: target.id },
      });

      assignmentRecords.push({
        customerId: cust.id,
        fromEmployeeId: cust.assignedEmployeeId,
        toEmployeeId: target.id,
        assignedByUserId: params.assignedByUserId,
        method: AssignmentMethod.AUTO,
        reason: 'Automatic equal workload distribution',
        assignedAt: now,
      });

      const entry = counts.get(target.id) || { employeeId: target.id, fullName: target.fullName, userId: target.userId, count: 0 };
      entry.count += 1;
      counts.set(target.id, entry);
    }

    if (assignmentRecords.length > 0) {
      await tx.customerAssignment.createMany({ data: assignmentRecords });
    }

    const distribution = Array.from(counts.values());
    for (const d of distribution) {
      await tx.employee.update({
        where: { id: d.employeeId },
        data: { lastAutoAssignedAt: now },
      });
      await tx.notification.create({
        data: {
          userId: d.userId,
          type: NotificationType.CUSTOMER_ASSIGNED,
          title: 'New Customers Assigned',
          message: `${d.count} customer(s) were assigned to you via automatic workload distribution.`,
          linkUrl: '/customers',
          entityType: 'BULK_ASSIGNMENT',
        },
      });
    }

    return {
      assignedCount: assignmentRecords.length,
      distribution: distribution.map(({ employeeId, fullName, count }) => ({ employeeId, fullName, count })),
    };
  });
}
