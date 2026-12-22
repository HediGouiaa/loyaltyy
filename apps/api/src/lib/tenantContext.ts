import type { Prisma } from '@prisma/client';
import { prisma } from './prisma.js';

/**
 * Runs a callback inside a Prisma transaction with PostgreSQL RLS scoped to `shopId`.
 * `set_config(..., true)` is transaction-local and automatically cleared on commit/rollback.
 */
export async function withTenantContext<T>(
  shopId: string,
  fn: (tx: Prisma.TransactionClient) => Promise<T>,
): Promise<T> {
  return prisma.$transaction(async (tx) => {
    await tx.$executeRaw`SELECT set_config('app.bypass_rls', 'off', true)`;
    await tx.$executeRaw`SELECT set_config('app.current_shop_id', ${shopId}, true)`;
    return fn(tx);
  });
}

/**
 * Runs a callback inside a Prisma transaction with RLS bypass enabled for
 * controlled platform-level or cross-shop authentication queries.
 */
export async function withBypassRls<T>(
  fn: (tx: Prisma.TransactionClient) => Promise<T>,
): Promise<T> {
  return prisma.$transaction(async (tx) => {
    await tx.$executeRaw`SELECT set_config('app.current_shop_id', '', true)`;
    await tx.$executeRaw`SELECT set_config('app.bypass_rls', 'on', true)`;
    return fn(tx);
  });
}
