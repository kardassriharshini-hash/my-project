import { Prisma, PrismaClient } from '@prisma/client';

type DbClient = PrismaClient | Prisma.TransactionClient;

export async function generateNextCustomerCode(db: DbClient): Promise<string> {
  const latest = await db.customer.findFirst({
    orderBy: { createdAt: 'desc' },
    select: { customerCode: true },
  });
  let maxNum = 0;
  if (latest?.customerCode) {
    const match = latest.customerCode.match(/(\d+)$/);
    if (match) maxNum = parseInt(match[1], 10);
  }
  const total = await db.customer.count();
  const next = Math.max(maxNum, total) + 1;
  return `CUST-${String(next).padStart(5, '0')}`;
}

export async function getNextCustomerSequence(db: DbClient): Promise<number> {
  const rows = await db.customer.findMany({
    select: { customerCode: true },
  });
  let maxNum = 0;
  for (const r of rows) {
    const match = r.customerCode.match(/(\d+)$/);
    if (match) {
      const n = parseInt(match[1], 10);
      if (n > maxNum) maxNum = n;
    }
  }
  return maxNum + 1;
}

export function formatCustomerCode(seq: number): string {
  return `CUST-${String(seq).padStart(5, '0')}`;
}

export async function generateNextEmployeeCode(db: DbClient): Promise<string> {
  const rows = await db.employee.findMany({
    select: { employeeCode: true },
  });
  let maxNum = 0;
  for (const r of rows) {
    const match = r.employeeCode.match(/(\d+)$/);
    if (match) {
      const n = parseInt(match[1], 10);
      if (n > maxNum) maxNum = n;
    }
  }
  return `EMP-${String(maxNum + 1).padStart(4, '0')}`;
}
