import { Router, Request, Response, NextFunction } from 'express';
import bcrypt from 'bcryptjs';
import { z } from 'zod';
import { NotificationType, RegistrationStatus, UserRole } from '@prisma/client';
import { prisma } from '../config/prisma';
import { authenticate, signAuthToken } from '../middleware/auth';
import { validateBody } from '../middleware/validate';
import { AppError } from '../middleware/errorHandler';
import { normalizeMobile, isValidMobile } from '../utils/phone';
import { env } from '../config/env';

const router = Router();

const loginSchema = z.object({
  email: z.string().email('Please enter a valid email address.'),
  password: z.string().min(1, 'Password is required.'),
});

const registerSchema = z.object({
  fullName: z.string().trim().min(2, 'Full name is required.').max(120),
  email: z.string().trim().email('Please enter a valid email address.'),
  phone: z.string().trim().min(10, 'Enter a valid mobile number.').max(20),
  department: z.string().trim().max(80).optional(),
  designation: z.string().trim().max(80).optional(),
  password: z.string().min(8, 'Password must be at least 8 characters long.').max(128),
});

const changePasswordSchema = z.object({
  currentPassword: z.string().min(1, 'Current password is required.'),
  newPassword: z.string().min(8, 'New password must be at least 8 characters long.').max(128),
});

function setAuthCookie(res: Response, token: string) {
  res.cookie('cr_token', token, {
    httpOnly: true,
    sameSite: 'lax',
    secure: env.isProd,
    maxAge: 7 * 24 * 60 * 60 * 1000,
    path: '/',
  });
}

router.post('/login', validateBody(loginSchema), async (req: Request, res: Response, next: NextFunction) => {
  try {
    const email = req.body.email.toLowerCase().trim();
    const { password } = req.body;

    const user = await prisma.user.findUnique({
      where: { email },
      include: {
        employee: { select: { id: true, employeeCode: true, department: true, designation: true, isActive: true } },
      },
    });

    if (!user) {
      // Check if there is a pending/rejected registration to provide a helpful message
      const reg = await prisma.employeeRegistration.findUnique({ where: { email } });
      if (reg?.status === RegistrationStatus.PENDING) {
        throw new AppError(403, 'Your registration is pending Admin approval. Please wait for Abhi to approve your account.');
      }
      if (reg?.status === RegistrationStatus.REJECTED) {
        throw new AppError(403, `Your registration was rejected.${reg.rejectionReason ? ` Reason: ${reg.rejectionReason}` : ''}`);
      }
      throw new AppError(401, 'Invalid email or password.');
    }

    const match = await bcrypt.compare(password, user.passwordHash);
    if (!match) {
      throw new AppError(401, 'Invalid email or password.');
    }

    if (!user.isActive || (user.employee && !user.employee.isActive)) {
      throw new AppError(403, 'Your account is currently deactivated. Please contact Admin.');
    }

    const token = signAuthToken(user);
    setAuthCookie(res, token);

    res.json({
      token,
      user: {
        id: user.id,
        fullName: user.fullName,
        email: user.email,
        phone: user.phone,
        role: user.role,
        employeeId: user.employee?.id ?? null,
        employeeCode: user.employee?.employeeCode ?? null,
        department: user.employee?.department ?? null,
        designation: user.employee?.designation ?? null,
      },
    });
  } catch (err) {
    next(err);
  }
});

router.post('/register', validateBody(registerSchema), async (req: Request, res: Response, next: NextFunction) => {
  try {
    const email = req.body.email.toLowerCase().trim();
    const normalizedPhone = normalizeMobile(req.body.phone);
    if (!isValidMobile(normalizedPhone)) {
      throw new AppError(400, 'Please enter a valid 10 to 15 digit mobile number.');
    }

    const existingUser = await prisma.user.findUnique({ where: { email } });
    if (existingUser) {
      throw new AppError(409, 'An account with this email already exists.');
    }

    const existingReg = await prisma.employeeRegistration.findUnique({ where: { email } });
    if (existingReg) {
      if (existingReg.status === RegistrationStatus.PENDING) {
        throw new AppError(409, 'A registration request with this email is already pending Admin approval.');
      }
      if (existingReg.status === RegistrationStatus.APPROVED) {
        throw new AppError(409, 'This email has already been approved. Please log in.');
      }
      // Allow re-submitting a previously rejected registration
      const passwordHash = await bcrypt.hash(req.body.password, 12);
      const updated = await prisma.employeeRegistration.update({
        where: { id: existingReg.id },
        data: {
          fullName: req.body.fullName,
          phone: normalizedPhone!,
          department: req.body.department || 'Sales',
          designation: req.body.designation || 'Property Advisor',
          passwordHash,
          status: RegistrationStatus.PENDING,
          rejectionReason: null,
          reviewedAt: null,
          reviewedById: null,
        },
        select: { id: true, fullName: true, email: true, status: true, createdAt: true },
      });
      res.status(201).json({
        message: 'Registration resubmitted and is pending Admin approval.',
        registration: updated,
      });
      return;
    }

    const passwordHash = await bcrypt.hash(req.body.password, 12);
    const registration = await prisma.employeeRegistration.create({
      data: {
        fullName: req.body.fullName,
        email,
        phone: normalizedPhone!,
        department: req.body.department || 'Sales',
        designation: req.body.designation || 'Property Advisor',
        passwordHash,
        status: RegistrationStatus.PENDING,
      },
      select: { id: true, fullName: true, email: true, phone: true, status: true, createdAt: true },
    });

    // Notify all active Admins
    const admins = await prisma.user.findMany({
      where: { role: UserRole.ADMIN, isActive: true },
      select: { id: true },
    });
    if (admins.length > 0) {
      await prisma.notification.createMany({
        data: admins.map((a) => ({
          userId: a.id,
          type: NotificationType.REGISTRATION_REQUEST,
          title: 'New Employee Registration',
          message: `${registration.fullName} (${registration.email}) requested access and is awaiting approval.`,
          linkUrl: '/admin/approvals',
          entityType: 'REGISTRATION',
          entityId: registration.id,
        })),
      });
    }

    res.status(201).json({
      message: 'Registration submitted successfully. Your account will be active once Admin approves it.',
      registration,
    });
  } catch (err) {
    next(err);
  }
});

router.post('/logout', (_req: Request, res: Response) => {
  res.clearCookie('cr_token', { path: '/' });
  res.json({ message: 'Logged out successfully.' });
});

router.get('/me', authenticate, async (req: Request, res: Response, next: NextFunction) => {
  try {
    const user = await prisma.user.findUnique({
      where: { id: req.user!.id },
      select: {
        id: true,
        fullName: true,
        email: true,
        phone: true,
        role: true,
        isActive: true,
        createdAt: true,
        employee: {
          select: { id: true, employeeCode: true, department: true, designation: true, isActive: true, joinedAt: true },
        },
      },
    });
    if (!user) throw new AppError(404, 'User not found.');

    res.json({
      user: {
        id: user.id,
        fullName: user.fullName,
        email: user.email,
        phone: user.phone,
        role: user.role,
        isActive: user.isActive,
        createdAt: user.createdAt,
        employeeId: user.employee?.id ?? null,
        employeeCode: user.employee?.employeeCode ?? null,
        department: user.employee?.department ?? null,
        designation: user.employee?.designation ?? null,
      },
    });
  } catch (err) {
    next(err);
  }
});

router.patch('/profile', authenticate, async (req: Request, res: Response, next: NextFunction) => {
  try {
    const schema = z.object({
      fullName: z.string().trim().min(2).max(120).optional(),
      phone: z.string().trim().max(20).optional(),
    });
    const parsed = schema.safeParse(req.body);
    if (!parsed.success) throw new AppError(400, 'Invalid profile data.');

    let phone = parsed.data.phone;
    if (phone !== undefined && phone.length > 0) {
      const normalized = normalizeMobile(phone);
      if (!isValidMobile(normalized)) throw new AppError(400, 'Please enter a valid phone number.');
      phone = normalized!;
    }

    const updated = await prisma.user.update({
      where: { id: req.user!.id },
      data: {
        ...(parsed.data.fullName ? { fullName: parsed.data.fullName } : {}),
        ...(phone !== undefined ? { phone } : {}),
      },
      select: { id: true, fullName: true, email: true, phone: true, role: true },
    });

    res.json({ message: 'Profile updated.', user: updated });
  } catch (err) {
    next(err);
  }
});

router.post('/change-password', authenticate, validateBody(changePasswordSchema), async (req: Request, res: Response, next: NextFunction) => {
  try {
    const user = await prisma.user.findUnique({ where: { id: req.user!.id } });
    if (!user) throw new AppError(404, 'User not found.');

    const ok = await bcrypt.compare(req.body.currentPassword, user.passwordHash);
    if (!ok) throw new AppError(400, 'Current password is incorrect.');

    const passwordHash = await bcrypt.hash(req.body.newPassword, 12);
    await prisma.user.update({
      where: { id: user.id },
      data: { passwordHash },
    });

    res.json({ message: 'Password updated successfully.' });
  } catch (err) {
    next(err);
  }
});

export default router;
