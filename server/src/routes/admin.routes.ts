import { Router, Request, Response, NextFunction } from 'express';
import bcrypt from 'bcryptjs';
import { z } from 'zod';
import { NotificationType, RegistrationStatus, UserRole } from '@prisma/client';
import { prisma } from '../config/prisma';
import { authenticate, requireRole } from '../middleware/auth';
import { validateBody } from '../middleware/validate';
import { AppError } from '../middleware/errorHandler';
import { generateNextEmployeeCode } from '../utils/idGenerator';
import { isValidMobile, normalizeMobile } from '../utils/phone';

const router = Router();

// All admin routes require ADMIN role
router.use(authenticate, requireRole(UserRole.ADMIN));

const createEmployeeSchema = z.object({
  fullName: z.string().trim().min(2).max(120),
  email: z.string().trim().email(),
  phone: z.string().trim().min(10).max(20),
  department: z.string().trim().max(80).default('Sales'),
  designation: z.string().trim().max(80).default('Property Advisor'),
  password: z.string().min(8).max(128),
});

const updateEmployeeSchema = z.object({
  fullName: z.string().trim().min(2).max(120).optional(),
  phone: z.string().trim().max(20).optional(),
  department: z.string().trim().max(80).optional(),
  designation: z.string().trim().max(80).optional(),
  isActive: z.boolean().optional(),
  newPassword: z.string().min(8).max(128).optional(),
});

const rejectSchema = z.object({
  reason: z.string().trim().max(300).optional(),
});

// Registration requests
router.get('/registrations', async (req: Request, res: Response, next: NextFunction) => {
  try {
    const statusParam = String(req.query.status || 'ALL').toUpperCase();
    const where =
      statusParam === 'PENDING' || statusParam === 'APPROVED' || statusParam === 'REJECTED'
        ? { status: statusParam as RegistrationStatus }
        : {};

    const registrations = await prisma.employeeRegistration.findMany({
      where,
      select: {
        id: true,
        fullName: true,
        email: true,
        phone: true,
        department: true,
        designation: true,
        status: true,
        rejectionReason: true,
        reviewedAt: true,
        createdAt: true,
        reviewedBy: { select: { fullName: true } },
      },
      orderBy: [{ status: 'asc' }, { createdAt: 'desc' }],
    });

    res.json({ registrations });
  } catch (err) {
    next(err);
  }
});

router.post('/registrations/:id/approve', async (req: Request, res: Response, next: NextFunction) => {
  try {
    const result = await prisma.$transaction(async (tx) => {
      const reg = await tx.employeeRegistration.findUnique({ where: { id: req.params.id } });
      if (!reg) throw new AppError(404, 'Registration request not found.');
      if (reg.status !== RegistrationStatus.PENDING) {
        throw new AppError(400, `Registration is already ${reg.status}.`);
      }

      const existingUser = await tx.user.findUnique({ where: { email: reg.email } });
      if (existingUser) {
        throw new AppError(409, 'A user with this email already exists.');
      }

      const employeeCode = await generateNextEmployeeCode(tx);

      const user = await tx.user.create({
        data: {
          fullName: reg.fullName,
          email: reg.email,
          phone: reg.phone,
          passwordHash: reg.passwordHash,
          role: UserRole.EMPLOYEE,
          isActive: true,
        },
      });

      const employee = await tx.employee.create({
        data: {
          userId: user.id,
          employeeCode,
          department: reg.department,
          designation: reg.designation,
          isActive: true,
        },
      });

      await tx.employeeRegistration.update({
        where: { id: reg.id },
        data: {
          status: RegistrationStatus.APPROVED,
          reviewedById: req.user!.id,
          reviewedAt: new Date(),
        },
      });

      await tx.notification.create({
        data: {
          userId: user.id,
          type: NotificationType.REGISTRATION_APPROVED,
          title: 'Account Approved',
          message: `Welcome to CALL REMINDER, ${user.fullName}! Your account (${employeeCode}) is now active.`,
          linkUrl: '/dashboard',
        },
      });

      return { user: { id: user.id, fullName: user.fullName, email: user.email }, employee };
    });

    res.json({
      message: `${result.user.fullName} approved and activated as ${result.employee.employeeCode}.`,
      ...result,
    });
  } catch (err) {
    next(err);
  }
});

router.post('/registrations/:id/reject', validateBody(rejectSchema), async (req: Request, res: Response, next: NextFunction) => {
  try {
    const reg = await prisma.employeeRegistration.findUnique({ where: { id: req.params.id } });
    if (!reg) throw new AppError(404, 'Registration request not found.');
    if (reg.status !== RegistrationStatus.PENDING) {
      throw new AppError(400, `Registration is already ${reg.status}.`);
    }

    const updated = await prisma.employeeRegistration.update({
      where: { id: reg.id },
      data: {
        status: RegistrationStatus.REJECTED,
        rejectionReason: req.body.reason || 'Not approved by Admin',
        reviewedById: req.user!.id,
        reviewedAt: new Date(),
      },
      select: { id: true, fullName: true, email: true, status: true, rejectionReason: true },
    });

    res.json({ message: 'Registration rejected.', registration: updated });
  } catch (err) {
    next(err);
  }
});

// Employee Management
router.get('/employees', async (req: Request, res: Response, next: NextFunction) => {
  try {
    const search = String(req.query.search || '').trim();
    const employees = await prisma.employee.findMany({
      where: search
        ? {
            OR: [
              { employeeCode: { contains: search, mode: 'insensitive' } },
              { department: { contains: search, mode: 'insensitive' } },
              { user: { fullName: { contains: search, mode: 'insensitive' } } },
              { user: { email: { contains: search, mode: 'insensitive' } } },
            ],
          }
        : undefined,
      include: {
        user: { select: { id: true, fullName: true, email: true, phone: true, isActive: true, createdAt: true } },
        _count: {
          select: {
            customers: true,
            calls: true,
            reminders: { where: { status: { in: ['PENDING', 'OVERDUE'] } } },
          },
        },
      },
      orderBy: { createdAt: 'desc' },
    });

    res.json({
      employees: employees.map((e) => ({
        id: e.id,
        userId: e.userId,
        employeeCode: e.employeeCode,
        fullName: e.user.fullName,
        email: e.user.email,
        phone: e.user.phone,
        department: e.department,
        designation: e.designation,
        isActive: e.isActive && e.user.isActive,
        joinedAt: e.joinedAt,
        customerCount: e._count.customers,
        callCount: e._count.calls,
        openReminderCount: e._count.reminders,
      })),
    });
  } catch (err) {
    next(err);
  }
});

router.post('/employees', validateBody(createEmployeeSchema), async (req: Request, res: Response, next: NextFunction) => {
  try {
    const email = req.body.email.toLowerCase().trim();
    const phone = normalizeMobile(req.body.phone);
    if (!isValidMobile(phone)) throw new AppError(400, 'Please enter a valid mobile number.');

    const existing = await prisma.user.findUnique({ where: { email } });
    if (existing) throw new AppError(409, 'A user with this email already exists.');

    const passwordHash = await bcrypt.hash(req.body.password, 12);

    const created = await prisma.$transaction(async (tx) => {
      const employeeCode = await generateNextEmployeeCode(tx);
      const user = await tx.user.create({
        data: {
          fullName: req.body.fullName,
          email,
          phone: phone!,
          passwordHash,
          role: UserRole.EMPLOYEE,
          isActive: true,
        },
      });
      const employee = await tx.employee.create({
        data: {
          userId: user.id,
          employeeCode,
          department: req.body.department,
          designation: req.body.designation,
          isActive: true,
        },
      });
      return { user, employee };
    });

    res.status(201).json({
      message: `Employee ${created.user.fullName} (${created.employee.employeeCode}) created.`,
      employee: {
        id: created.employee.id,
        userId: created.user.id,
        employeeCode: created.employee.employeeCode,
        fullName: created.user.fullName,
        email: created.user.email,
        phone: created.user.phone,
        department: created.employee.department,
        designation: created.employee.designation,
        isActive: created.employee.isActive,
      },
    });
  } catch (err) {
    next(err);
  }
});

router.patch('/employees/:id', validateBody(updateEmployeeSchema), async (req: Request, res: Response, next: NextFunction) => {
  try {
    const emp = await prisma.employee.findUnique({
      where: { id: req.params.id },
      include: { user: true },
    });
    if (!emp) throw new AppError(404, 'Employee not found.');

    let phone = req.body.phone;
    if (phone !== undefined && phone.length > 0) {
      const norm = normalizeMobile(phone);
      if (!isValidMobile(norm)) throw new AppError(400, 'Please enter a valid mobile number.');
      phone = norm!;
    }

    const passwordHash = req.body.newPassword ? await bcrypt.hash(req.body.newPassword, 12) : undefined;

    await prisma.$transaction(async (tx) => {
      await tx.user.update({
        where: { id: emp.userId },
        data: {
          ...(req.body.fullName !== undefined ? { fullName: req.body.fullName } : {}),
          ...(phone !== undefined ? { phone } : {}),
          ...(req.body.isActive !== undefined ? { isActive: req.body.isActive } : {}),
          ...(passwordHash ? { passwordHash } : {}),
        },
      });
      await tx.employee.update({
        where: { id: emp.id },
        data: {
          ...(req.body.department !== undefined ? { department: req.body.department } : {}),
          ...(req.body.designation !== undefined ? { designation: req.body.designation } : {}),
          ...(req.body.isActive !== undefined ? { isActive: req.body.isActive } : {}),
        },
      });
    });

    res.json({ message: 'Employee updated successfully.' });
  } catch (err) {
    next(err);
  }
});

export default router;
