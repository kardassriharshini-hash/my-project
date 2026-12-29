import { Router, Request, Response, NextFunction } from 'express';
import { UserRole } from '@prisma/client';
import { prisma } from '../config/prisma';
import { authenticate } from '../middleware/auth';
import { AppError } from '../middleware/errorHandler';
import { analyzeCustomerById, generateWorkspaceInsights } from '../services/aiService';

const router = Router();
router.use(authenticate);

router.get('/insights', async (req: Request, res: Response, next: NextFunction) => {
  try {
    const isAdmin = req.user!.role === UserRole.ADMIN;
    const insights = await generateWorkspaceInsights({
      employeeId: req.user!.employeeId,
      isAdmin,
    });
    res.json(insights);
  } catch (err) {
    next(err);
  }
});

router.post('/customers/:id/analyze', async (req: Request, res: Response, next: NextFunction) => {
  try {
    const isAdmin = req.user!.role === UserRole.ADMIN;
    const customer = await prisma.customer.findUnique({ where: { id: req.params.id } });
    if (!customer) throw new AppError(404, 'Customer not found.');
    if (!isAdmin && customer.assignedEmployeeId !== req.user!.employeeId) {
      throw new AppError(403, 'You are not authorized to analyze this customer.');
    }

    const analysis = await analyzeCustomerById(customer.id, true);
    if (!analysis) throw new AppError(404, 'Customer not found.');

    res.json({ analysis });
  } catch (err) {
    next(err);
  }
});

router.post('/customers/:id/apply-priority', async (req: Request, res: Response, next: NextFunction) => {
  try {
    const isAdmin = req.user!.role === UserRole.ADMIN;
    const customer = await prisma.customer.findUnique({ where: { id: req.params.id } });
    if (!customer) throw new AppError(404, 'Customer not found.');
    if (!isAdmin && customer.assignedEmployeeId !== req.user!.employeeId) {
      throw new AppError(403, 'You are not authorized to update this customer.');
    }

    const analysis = await analyzeCustomerById(customer.id, false);
    if (!analysis) throw new AppError(404, 'Customer not found.');

    await prisma.customer.update({
      where: { id: customer.id },
      data: { priority: analysis.recommendedPriority },
    });

    res.json({
      message: `Priority updated to ${analysis.recommendedPriority} based on AI analysis.`,
      analysis,
    });
  } catch (err) {
    next(err);
  }
});

export default router;
