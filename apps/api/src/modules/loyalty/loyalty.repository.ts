import type { MembershipTier } from '@loyalty/shared';
import { prisma } from '../../lib/prisma.js';
import { withTenantContext } from '../../lib/tenantContext.js';

export interface LockedMembershipRow {
  id: string;
  shop_id: string;
  user_id: string;
  points_balance: number;
  lifetime_points: number;
  tier: MembershipTier;
}

export const loyaltyRepository = {
  findActiveShopBySlug(slug: string) {
    return prisma.shop.findFirst({
      where: { slug, status: 'active' },
      select: {
        id: true,
        slug: true,
        name: true,
        logoUrl: true,
        primaryColor: true,
        secondaryColor: true,
        pointsRuleJson: true,
        tierThresholdsJson: true,
      },
    });
  },

  findShopConfigById(shopId: string) {
    return prisma.shop.findUnique({
      where: { id: shopId },
      select: {
        id: true,
        pointsRuleJson: true,
        tierThresholdsJson: true,
      },
    });
  },

  findOrCreateMembership(shopId: string, userId: string) {
    return withTenantContext(shopId, (tx) =>
      tx.membership.upsert({
        where: { shopId_userId: { shopId, userId } },
        update: {},
        create: { shopId, userId },
      }),
    );
  },

  findMembershipForUser(shopId: string, userId: string) {
    return withTenantContext(shopId, (tx) =>
      tx.membership.findUnique({
        where: { shopId_userId: { shopId, userId } },
      }),
    );
  },

  listLedgerForMembership(shopId: string, membershipId: string) {
    return withTenantContext(shopId, (tx) =>
      tx.pointsLedger.findMany({
        where: { shopId, membershipId },
        include: { reward: { select: { id: true, title: true } } },
        orderBy: { createdAt: 'desc' },
        take: 100,
      }),
    );
  },

  createQrTokenRecord(
    shopId: string,
    input: {
      membershipId: string;
      type: 'earn' | 'redeem';
      rewardId?: string;
      jti: string;
      expiresAt: Date;
    },
  ) {
    return withTenantContext(shopId, (tx) =>
      tx.qrToken.create({
        data: {
          shopId,
          membershipId: input.membershipId,
          type: input.type,
          rewardId: input.rewardId ?? null,
          jti: input.jti,
          expiresAt: input.expiresAt,
        },
      }),
    );
  },

  findRewardInShop(shopId: string, rewardId: string) {
    return withTenantContext(shopId, (tx) =>
      tx.reward.findFirst({
        where: { id: rewardId, shopId, isActive: true },
      }),
    );
  },
};
