import { NextFunction, Request, Response } from 'express';
import { Prisma } from '@prisma/client';

export class AppError extends Error {
  statusCode: number;
  constructor(statusCode: number, message: string) {
    super(message);
    this.statusCode = statusCode;
  }
}

export function notFoundHandler(req: Request, res: Response): void {
  res.status(404).json({ message: `Route not found: ${req.method} ${req.originalUrl}` });
}

export function errorHandler(
  err: Error & { statusCode?: number; code?: string },
  _req: Request,
  res: Response,
  _next: NextFunction
): void {
  if (err instanceof AppError) {
    res.status(err.statusCode).json({ message: err.message });
    return;
  }

  if (err instanceof Prisma.PrismaClientKnownRequestError) {
    if (err.code === 'P2002') {
      const target = Array.isArray(err.meta?.target) ? err.meta.target.join(', ') : 'field';
      res.status(409).json({ message: `A record with this ${target} already exists.` });
      return;
    }
    if (err.code === 'P2025') {
      res.status(404).json({ message: 'Requested record was not found.' });
      return;
    }
    if (err.code === 'P2003') {
      res.status(400).json({ message: 'Invalid related record reference.' });
      return;
    }
  }

  if (err.message === 'Invalid file type') {
    res.status(400).json({ message: 'Only Excel (.xlsx, .xls) and CSV (.csv) files are allowed.' });
    return;
  }

  console.error('[API Error]', err);
  res.status(err.statusCode || 500).json({
    message: err.statusCode && err.statusCode < 500 ? err.message : 'An unexpected server error occurred.',
  });
}
