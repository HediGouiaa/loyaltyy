import { prisma } from '../../lib/prisma.js';
import { recordAuditLog } from '../../lib/audit.js';
import { withTenantContext } from '../../lib/tenantContext.js';

export const rewardsRepository = {
  findActiveShopBySlug(slug: string) {
    return prisma.shop.findFirst({
      where: { slug, status: 'active' },
      select: { id: true },
    });
  },

  listByShop(shopId: string, onlyActive: boolean) {
    return withTenantContext(shopId, (tx) =>
      tx.reward.findMany({
        where: onlyActive ? { shopId, isActive: true } : { shopId },
        orderBy: { pointsCost: 'asc' },
      }),
    );
  },

  create(
    shopId: string,
    actor: { userId: string; role: string },
    input: {
      title: string;
      description?: string;
      pointsCost: number;
      imageUrl?: string;
      isActive: boolean;
      stock?: number | null;
    },
  ) {
    return withTenantContext(shopId, async (tx) => {
      const reward = await tx.reward.create({
        data: {
          shopId,
          title: input.title,
          description: input.description ?? null,
          pointsCost: input.pointsCost,
          imageUrl: input.imageUrl ?? null,
          isActive: input.isActive,
          stock: input.stock ?? null,
        },
      });
      await recordAuditLog(tx, {
        shopId,
        actorUserId: actor.userId,
        actorRole: actor.role,
        action: 'reward.create',
        targetType: 'reward',
        targetId: reward.id,
        metadata: { title: reward.title, pointsCost: reward.pointsCost },
      });
      return reward;
    });
  },

  update(
    shopId: string,
    rewardId: string,
    actor: { userId: string; role: string },
    data: {
      title?: string;
      description?: string | null;
      pointsCost?: number;
      imageUrl?: string | null;
      isActive?: boolean;
      stock?: number | null;
    },
  ) {
    return withTenantContext(shopId, async (tx) => {
      const res = await tx.reward.updateMany({
        where: { id: rewardId, shopId },
        data,
      });
      if (res.count > 0) {
        await recordAuditLog(tx, {
          shopId,
          actorUserId: actor.userId,
          actorRole: actor.role,
          action: 'reward.update',
          targetType: 'reward',
          targetId: rewardId,
          metadata: data as Record<string, unknown>,
        });
      }
      return res;
    });
  },

  remove(
    shopId: string,
    rewardId: string,
    actor: { userId: string; role: string },
  ) {
    return withTenantContext(shopId, async (tx) => {
      const res = await tx.reward.deleteMany({
        where: { id: rewardId, shopId },
      });
      if (res.count > 0) {
        await recordAuditLog(tx, {
          shopId,
          actorUserId: actor.userId,
          actorRole: actor.role,
          action: 'reward.delete',
          targetType: 'reward',
          targetId: rewardId,
        });
      }
      return res;
    });
  },
};
