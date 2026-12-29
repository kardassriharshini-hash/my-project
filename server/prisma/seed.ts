import { PrismaClient, UserRole } from '@prisma/client';
import bcrypt from 'bcryptjs';
import dotenv from 'dotenv';

dotenv.config();

const prisma = new PrismaClient();

async function main() {
  const adminName = process.env.SEED_ADMIN_NAME || 'Abhi';
  const adminEmail = (process.env.SEED_ADMIN_EMAIL || 'admin@callreminder.com').toLowerCase().trim();
  const adminPassword = process.env.SEED_ADMIN_PASSWORD || 'ChangeMe@123';

  const existing = await prisma.user.findUnique({ where: { email: adminEmail } });

  if (!existing) {
    const passwordHash = await bcrypt.hash(adminPassword, 12);
    await prisma.user.create({
      data: {
        fullName: adminName,
        email: adminEmail,
        phone: '+910000000000',
        passwordHash,
        role: UserRole.ADMIN,
        isActive: true,
      },
    });
    console.log(`Seeded Admin account: ${adminName} <${adminEmail}>`);
  } else {
    console.log(`Admin account already exists: ${existing.fullName} <${existing.email}>`);
  }

  console.log('Seed complete. No fake dashboard data was inserted.');
  console.log('Tip: Register employees from /register or create them directly from the Admin -> Employees page.');
}

main()
  .catch((err) => {
    console.error('Seed failed:', err);
    process.exit(1);
  })
  .finally(async () => {
    await prisma.$disconnect();
  });
