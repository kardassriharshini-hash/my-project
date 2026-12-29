import { Router, Request, Response, NextFunction } from 'express';
import * as XLSX from 'xlsx';
import { UserRole } from '@prisma/client';
import { authenticate, requireRole } from '../middleware/auth';
import {
  getAdminOverview,
  getEmployeeDashboard,
  getEmployeePerformanceReport,
  getTrendReport,
} from '../services/analyticsService';
import { runReminderSweep } from '../services/reminderService';
import { getTodayDateString } from '../utils/dates';

const router = Router();
router.use(authenticate);

router.get('/employee-dashboard', async (req: Request, res: Response, next: NextFunction) => {
  try {
    await runReminderSweep();
    if (!req.user!.employeeId) {
      res.status(400).json({ message: 'No employee profile linked to this account.' });
      return;
    }
    const data = await getEmployeeDashboard(req.user!.employeeId);
    res.json(data);
  } catch (err) {
    next(err);
  }
});

router.get('/admin-overview', requireRole(UserRole.ADMIN), async (_req: Request, res: Response, next: NextFunction) => {
  try {
    await runReminderSweep();
    const overview = await getAdminOverview();
    res.json(overview);
  } catch (err) {
    next(err);
  }
});

router.get('/employee-performance', requireRole(UserRole.ADMIN), async (req: Request, res: Response, next: NextFunction) => {
  try {
    const rawRange = String(req.query.range || 'all').toLowerCase();
    const range = (['daily', 'weekly', 'monthly', 'all'].includes(rawRange) ? rawRange : 'all') as
      | 'daily'
      | 'weekly'
      | 'monthly'
      | 'all';
    const rows = await getEmployeePerformanceReport(range);
    res.json({ range, employees: rows });
  } catch (err) {
    next(err);
  }
});

router.get('/trends', requireRole(UserRole.ADMIN), async (req: Request, res: Response, next: NextFunction) => {
  try {
    const rawRange = String(req.query.range || 'weekly').toLowerCase();
    const range = (['daily', 'weekly', 'monthly'].includes(rawRange) ? rawRange : 'weekly') as
      | 'daily'
      | 'weekly'
      | 'monthly';
    const series = await getTrendReport(range);
    res.json({ range, series });
  } catch (err) {
    next(err);
  }
});

router.get('/export-performance', requireRole(UserRole.ADMIN), async (req: Request, res: Response, next: NextFunction) => {
  try {
    const rawRange = String(req.query.range || 'monthly').toLowerCase();
    const range = (['daily', 'weekly', 'monthly', 'all'].includes(rawRange) ? rawRange : 'monthly') as
      | 'daily'
      | 'weekly'
      | 'monthly'
      | 'all';
    const format = String(req.query.format || 'xlsx').toLowerCase() === 'csv' ? 'csv' : 'xlsx';
    const rows = await getEmployeePerformanceReport(range);

    const sheetData = rows.map((r) => ({
      'Employee Code': r.employeeCode,
      'Employee Name': r.fullName,
      Department: r.department,
      Status: r.isActive ? 'Active' : 'Inactive',
      'Assigned Customers': r.assignedCustomers,
      'Total Calls': r.totalCalls,
      'Completed Follow-ups': r.completedFollowUps,
      'Pending Follow-ups': r.pendingFollowUps,
      'Overdue Follow-ups': r.overdueFollowUps,
      'BUY Customers': r.buyCustomers,
      'Converted Customers': r.convertedCustomers,
      'HOLD Customers': r.holdCustomers,
      'Conversion Rate (%)': r.conversionRate,
    }));

    const ws = XLSX.utils.json_to_sheet(sheetData);
    const wb = XLSX.utils.book_new();
    XLSX.utils.book_append_sheet(wb, ws, 'Performance');
    const tag = `${range}-${getTodayDateString()}`;

    if (format === 'csv') {
      const csv = XLSX.utils.sheet_to_csv(ws);
      res.setHeader('Content-Type', 'text/csv; charset=utf-8');
      res.setHeader('Content-Disposition', `attachment; filename="employee-performance-${tag}.csv"`);
      res.send(csv);
    } else {
      const buf = XLSX.write(wb, { type: 'buffer', bookType: 'xlsx' }) as Buffer;
      res.setHeader('Content-Type', 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet');
      res.setHeader('Content-Disposition', `attachment; filename="employee-performance-${tag}.xlsx"`);
      res.send(buf);
    }
  } catch (err) {
    next(err);
  }
});

export default router;
