import { Router, Request, Response, NextFunction } from 'express';
import { z } from 'zod';
import { AssignmentMethod, UserRole } from '@prisma/client';
import { prisma } from '../config/prisma';
import { authenticate, requireRole } from '../middleware/auth';
import { validateBody } from '../middleware/validate';
import { assignCustomerToEmployee, autoDistributeCustomers } from '../services/assignmentService';

const router = Router();
router.use(authenticate, requireRole(UserRole.ADMIN));

const bulkManualSchema = z.object({
  customerIds: z.array(z.string().min(1)).min(1),
  toEmployeeId: z.string().min(1),
  reason: z.string().trim().max(300).optional(),
});

const autoDistributeSchema = z.object({
  customerIds: z.array(z.string().min(1)).optional(),
  onlyUnassigned: z.boolean().default(true),
});

router.get('/history', async (req: Request, res: Response, next: NextFunction) => {
  try {
    const limit = Math.min(200, Math.max(10, parseInt(String(req.query.limit || '50'), 10)));
    const history = await prisma.customerAssignment.findMany({
      include: {
        customer: { select: { id: true, customerCode: true, fullName: true, primaryMobile: true } },
        fromEmployee: { select: { id: true, employeeCode: true, user: { select: { fullName: true } } } },
        toEmployee: { select: { id: true, employeeCode: true, user: { select: { fullName: true } } } },
        assignedBy: { select: { fullName: true, role: true } },
      },
      orderBy: { assignedAt: 'desc' },
      take: limit,
    });
    res.json({ history });
  } catch (err) {
    next(err);
  }
});

router.get('/workloads', async (_req: Request, res: Response, next: NextFunction) => {
  try {
    const [employees, unassignedCount] = await Promise.all([
      prisma.employee.findMany({
        where: { isActive: true, user: { isActive: true } },
        select: {
          id: true,
          employeeCode: true,
          department: true,
          user: { select: { fullName: true, email: true } },
          _count: {
            select: {
              customers: true,
              reminders: { where: { status: { in: ['PENDING', 'OVERDUE'] } } },
            },
          },
        },
        orderBy: { employeeCode: 'asc' },
      }),
      prisma.customer.count({ where: { assignedEmployeeId: null } }),
    ]);

    res.json({
      unassignedCount,
      employees: employees.map((e) => ({
        id: e.id,
        employeeCode: e.employeeCode,
        fullName: e.user.fullName,
        email: e.user.email,
        department: e.department,
        totalCustomers: e._count.customers,
        openReminders: e._count.reminders,
      })),
    });
  } catch (err) {
    next(err);
  }
});

router.post('/manual', validateBody(bulkManualSchema), async (req: Request, res: Response, next: NextFunction) => {
  try {
    const results = [];
    for (const customerId of req.body.customerIds) {
      const r = await assignCustomerToEmployee({
        customerId,
        toEmployeeId: req.body.toEmployeeId,
        assignedByUserId: req.user!.id,
        method: AssignmentMethod.MANUAL,
        reason: req.body.reason,
      });
      results.push(r.customer.id);
    }
    res.json({ message: `${results.length} customer(s) assigned successfully.`, count: results.length });
  } catch (err) {
    next(err);
  }
});

router.post('/auto-distribute', validateBody(autoDistributeSchema), async (req: Request, res: Response, next: NextFunction) => {
  try {
    const result = await autoDistributeCustomers({
      customerIds: req.body.customerIds,
      onlyUnassigned: req.body.onlyUnassigned,
      assignedByUserId: req.user!.id,
    });
    res.json({
      message: result.assignedCount > 0
        ? `Distributed ${result.assignedCount} customer(s) equally across active employees.`
        : 'No matching customers available to distribute.',
      ...result,
    });
  } catch (err) {
    next(err);
  }
});

export default router;
