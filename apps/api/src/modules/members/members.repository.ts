import { prisma } from '../../lib/prisma.js';
import { withTenantContext } from '../../lib/tenantContext.js';

export const membersRepository = {
  findActiveShopBySlug(slug: string) {
    return prisma.shop.findFirst({
      where: { slug, status: 'active' },
      select: { id: true, slug: true, name: true },
    });
  },

  upsertMembership(shopId: string, userId: string) {
    return withTenantContext(shopId, (tx) =>
      tx.membership.upsert({
        where: { shopId_userId: { shopId, userId } },
        update: {},
        create: { shopId, userId },
      }),
    );
  },

  listByShop(shopId: string) {
    return withTenantContext(shopId, (tx) =>
      tx.membership.findMany({
        where: { shopId },
        include: {
          user: { select: { id: true, email: true, fullName: true } },
        },
        orderBy: { createdAt: 'desc' },
      }),
    );
  },

  findByIdInShop(shopId: string, memberId: string) {
    return withTenantContext(shopId, (tx) =>
      tx.membership.findFirst({
        where: { id: memberId, shopId },
        include: {
          user: { select: { id: true, email: true, fullName: true } },
        },
      }),
    );
  },
};
