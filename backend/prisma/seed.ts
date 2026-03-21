/**
 * prisma/seed.ts
 *
 * Development seed only — creates a sample household business (HKD) with a
 * default OWNER account so developers can log in immediately after `prisma migrate dev`.
 *
 * Production note:
 *   This seed file should NEVER be run against the production database.
 *   The deploy pipeline does NOT invoke `prisma db seed`; it only runs
 *   `prisma migrate deploy` to apply schema migrations.
 *   If you need to initialise a fresh production DB owner account, do so
 *   through the application's registration API after deployment.
 */

import { PrismaClient, UserRole, VatMethod } from '@prisma/client';
import bcrypt from 'bcryptjs';

const prisma = new PrismaClient();

async function main(): Promise<void> {
  if (process.env['NODE_ENV'] === 'production') {
    console.error('ERROR: seed.ts must not run in production. Aborting.');
    process.exit(1);
  }

  console.warn('Seeding development database...');

  // ── 1. BusinessProfile ────────────────────────────────────────────────────
  const business = await prisma.businessProfile.upsert({
    where: { taxCode: '0123456789' },
    update: {},
    create: {
      taxCode: '0123456789',
      businessName: 'Hộ Kinh Doanh Thử Nghiệm',
      ownerName: 'Nguyễn Văn A',
      address: '123 Đường Nguyễn Trãi, Quận 1, TP.HCM',
      phone: '0901234567',
      email: 'demo@hkd-test.vn',
      businessType: 'Thương mại',
      vatMethod: VatMethod.DIRECT,
      defaultVatRate: 10,
    },
  });

  // ── 2. Default OWNER user ─────────────────────────────────────────────────
  const passwordHash = await bcrypt.hash('Admin@123', 12);

  await prisma.user.upsert({
    where: { businessProfileId_username: { businessProfileId: business.id, username: 'admin' } },
    update: {},
    create: {
      businessProfileId: business.id,
      username: 'admin',
      passwordHash,
      role: UserRole.OWNER,
      isActive: true,
    },
  });

  console.warn('Seed complete.');
  console.warn(`  Business: ${business.businessName} (taxCode: ${business.taxCode})`);
  console.warn('  Login:    username=admin  password=Admin@123');
}

main()
  .catch((err: unknown) => {
    console.error('Seed failed:', err);
    process.exit(1);
  })
  .finally(() => void prisma.$disconnect());
