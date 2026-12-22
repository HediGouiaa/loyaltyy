import { resolve } from 'node:path';
import dotenv from 'dotenv';
import { PrismaClient } from '@prisma/client';
import { PrismaPg } from '@prisma/adapter-pg';
import pg from 'pg';

dotenv.config();
dotenv.config({ path: resolve(import.meta.dirname, '../../../.env') });

const connectionString =
  process.env.MIGRATION_DATABASE_URL ?? process.env.DATABASE_URL ?? '';
if (!connectionString) {
  throw new Error('DATABASE_URL or MIGRATION_DATABASE_URL is required to seed');
}

const pool = new pg.Pool({ connectionString });
const prisma = new PrismaClient({ adapter: new PrismaPg(pool) });

async function main() {
  // Placeholder hash for dev seed only (replaced with real Argon2id hashes in Phase 2 auth)
  const devPlaceholderHash = '$argon2id$v=19$m=65536,t=3,p=4$devseedplaceholder$devseedplaceholder';

  const platformAdmin = await prisma.user.upsert({
    where: { email: 'admin@loyalty.local' },
    update: {},
    create: {
      email: 'admin@loyalty.local',
      passwordHash: devPlaceholderHash,
      fullName: 'Platform Admin',
      platformRole: 'platform_admin',
      emailVerifiedAt: new Date(),
    },
  });

  const shop1 = await prisma.shop.upsert({
    where: { slug: 'arabica-house' },
    update: {},
    create: {
      slug: 'arabica-house',
      name: 'Arabica House',
      primaryColor: '#6F4E37',
      secondaryColor: '#D2B48C',
    },
  });

  const shop2 = await prisma.shop.upsert({
    where: { slug: 'roast-lab' },
    update: {},
    create: {
      slug: 'roast-lab',
      name: 'Roast Lab',
      primaryColor: '#1E3A5F',
      secondaryColor: '#E5C158',
    },
  });

  const owner1 = await prisma.user.upsert({
    where: { email: 'owner@arabica.local' },
    update: {},
    create: {
      email: 'owner@arabica.local',
      passwordHash: devPlaceholderHash,
      fullName: 'Arabica Owner',
      emailVerifiedAt: new Date(),
    },
  });

  const owner2 = await prisma.user.upsert({
    where: { email: 'owner@roastlab.local' },
    update: {},
    create: {
      email: 'owner@roastlab.local',
      passwordHash: devPlaceholderHash,
      fullName: 'Roast Lab Owner',
      emailVerifiedAt: new Date(),
    },
  });

  await prisma.shopStaff.upsert({
    where: { shopId_userId: { shopId: shop1.id, userId: owner1.id } },
    update: {},
    create: { shopId: shop1.id, userId: owner1.id, role: 'owner' },
  });

  await prisma.shopStaff.upsert({
    where: { shopId_userId: { shopId: shop2.id, userId: owner2.id } },
    update: {},
    create: { shopId: shop2.id, userId: owner2.id, role: 'owner' },
  });

  const customer = await prisma.user.upsert({
    where: { email: 'customer@loyalty.local' },
    update: {},
    create: {
      email: 'customer@loyalty.local',
      passwordHash: devPlaceholderHash,
      fullName: 'Demo Customer',
      emailVerifiedAt: new Date(),
    },
  });

  await prisma.membership.upsert({
    where: { shopId_userId: { shopId: shop1.id, userId: customer.id } },
    update: {},
    create: { shopId: shop1.id, userId: customer.id, pointsBalance: 50, lifetimePoints: 50 },
  });

  await prisma.membership.upsert({
    where: { shopId_userId: { shopId: shop2.id, userId: customer.id } },
    update: {},
    create: { shopId: shop2.id, userId: customer.id, pointsBalance: 20, lifetimePoints: 20 },
  });

  console.log('Seeded:', {
    platformAdmin: platformAdmin.email,
    shops: [shop1.slug, shop2.slug],
    customer: customer.email,
  });
}

main()
  .catch((err) => {
    console.error(err);
    process.exit(1);
  })
  .finally(async () => {
    await prisma.$disconnect();
    await pool.end();
  });
