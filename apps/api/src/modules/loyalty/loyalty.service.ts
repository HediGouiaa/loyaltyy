import { randomUUID } from 'node:crypto';
import type { Prisma } from '@prisma/client';
import {
  PointsRuleSchema,
  TierThresholdsSchema,
  type MembershipTier,
} from '@loyalty/shared';
import { getEnv } from '../../config/env.js';
import { recordAuditLog } from '../../lib/audit.js';
import { signQrToken, verifyQrToken } from '../../lib/qrTokens.js';
import { withTenantContext } from '../../lib/tenantContext.js';
import { AppError } from '../../middleware/errorHandler.js';
import { loyaltyRepository, type LockedMembershipRow } from './loyalty.repository.js';

function computeTier(
  lifetimePoints: number,
  thresholds: { bronze: number; silver: number; gold: number },
): MembershipTier {
  if (lifetimePoints >= thresholds.gold) return 'gold';
  if (lifetimePoints >= thresholds.silver) return 'silver';
  return 'bronze';
}

function nextTierProgress(
  lifetimePoints: number,
  thresholds: { bronze: number; silver: number; gold: number },
) {
  if (lifetimePoints < thresholds.silver) {
    return {
      nextTier: 'silver' as const,
      pointsToNextTier: thresholds.silver - lifetimePoints,
    };
  }
  if (lifetimePoints < thresholds.gold) {
    return {
      nextTier: 'gold' as const,
      pointsToNextTier: thresholds.gold - lifetimePoints,
    };
  }
  return { nextTier: null, pointsToNextTier: 0 };
}

async function lockMembershipRow(
  tx: Prisma.TransactionClient,
  shopId: string,
  membershipId: string,
): Promise<LockedMembershipRow> {
  const rows = await tx.$queryRaw<LockedMembershipRow[]>`
    SELECT id, shop_id, user_id, points_balance, lifetime_points, tier
    FROM memberships
    WHERE id = ${membershipId}::uuid AND shop_id = ${shopId}::uuid
    FOR UPDATE
  `;
  const row = rows[0];
  if (!row) {
    throw new AppError(404, 'MEMBER_NOT_FOUND', 'Membership not found in this shop');
  }
  return row;
}

export const loyaltyService = {
  async getCard(userId: string, shopSlug: string) {
    const shop = await loyaltyRepository.findActiveShopBySlug(shopSlug);
    if (!shop) {
      throw new AppError(404, 'SHOP_NOT_FOUND', 'Shop not found');
    }

    const membership = await loyaltyRepository.findOrCreateMembership(shop.id, userId);
    const thresholds = TierThresholdsSchema.parse(shop.tierThresholdsJson);
    const progress = nextTierProgress(membership.lifetimePoints, thresholds);

    return {
      shop: {
        id: shop.id,
        slug: shop.slug,
        name: shop.name,
        logoUrl: shop.logoUrl,
        primaryColor: shop.primaryColor,
        secondaryColor: shop.secondaryColor,
      },
      card: {
        membershipId: membership.id,
        pointsBalance: membership.pointsBalance,
        lifetimePoints: membership.lifetimePoints,
        tier: membership.tier,
        ...progress,
      },
    };
  },

  async getHistory(userId: string, shopSlug: string) {
    const shop = await loyaltyRepository.findActiveShopBySlug(shopSlug);
    if (!shop) {
      throw new AppError(404, 'SHOP_NOT_FOUND', 'Shop not found');
    }
    const membership = await loyaltyRepository.findMembershipForUser(shop.id, userId);
    if (!membership) {
      return [];
    }
    return loyaltyRepository.listLedgerForMembership(shop.id, membership.id);
  },

  async generateEarnQr(userId: string, shopSlug: string) {
    const shop = await loyaltyRepository.findActiveShopBySlug(shopSlug);
    if (!shop) {
      throw new AppError(404, 'SHOP_NOT_FOUND', 'Shop not found');
    }
    const membership = await loyaltyRepository.findOrCreateMembership(shop.id, userId);
    const jti = randomUUID();
    const ttlSeconds = getEnv().QR_TOKEN_TTL_SECONDS;
    const expiresAt = new Date(Date.now() + ttlSeconds * 1000);

    await loyaltyRepository.createQrTokenRecord(shop.id, {
      membershipId: membership.id,
      type: 'earn',
      jti,
      expiresAt,
    });

    const qrToken = signQrToken({
      jti,
      sub: membership.id,
      shopId: shop.id,
      type: 'earn',
    });

    return { qrToken, expiresAt: expiresAt.toISOString(), ttlSeconds };
  },

  async generateRedeemQr(userId: string, shopSlug: string, rewardId: string) {
    const shop = await loyaltyRepository.findActiveShopBySlug(shopSlug);
    if (!shop) {
      throw new AppError(404, 'SHOP_NOT_FOUND', 'Shop not found');
    }
    const membership = await loyaltyRepository.findOrCreateMembership(shop.id, userId);
    const reward = await loyaltyRepository.findRewardInShop(shop.id, rewardId);
    if (!reward) {
      throw new AppError(404, 'REWARD_NOT_FOUND', 'Reward not found or inactive');
    }
    if (membership.pointsBalance < reward.pointsCost) {
      throw new AppError(400, 'INSUFFICIENT_POINTS', 'Not enough points for this reward');
    }
    if (reward.stock !== null && reward.stock <= 0) {
      throw new AppError(400, 'OUT_OF_STOCK', 'Reward is out of stock');
    }

    const jti = randomUUID();
    const ttlSeconds = getEnv().QR_TOKEN_TTL_SECONDS;
    const expiresAt = new Date(Date.now() + ttlSeconds * 1000);

    await loyaltyRepository.createQrTokenRecord(shop.id, {
      membershipId: membership.id,
      type: 'redeem',
      rewardId: reward.id,
      jti,
      expiresAt,
    });

    const qrToken = signQrToken({
      jti,
      sub: membership.id,
      shopId: shop.id,
      type: 'redeem',
      rewardId: reward.id,
    });

    return { qrToken, expiresAt: expiresAt.toISOString(), ttlSeconds, reward };
  },

  async scanEarn(
    shopId: string,
    staffUserId: string,
    input: { qrToken: string; idempotencyKey: string; purchaseAmount?: number },
  ) {
    let payload;
    try {
      payload = verifyQrToken(input.qrToken);
    } catch {
      throw new AppError(400, 'INVALID_QR_TOKEN', 'QR token is invalid or expired');
    }

    if (payload.type !== 'earn' || payload.shopId !== shopId) {
      throw new AppError(403, 'QR_SHOP_MISMATCH', 'QR token does not belong to this shop or type');
    }

    const shopConfig = await loyaltyRepository.findShopConfigById(shopId);
    if (!shopConfig) {
      throw new AppError(404, 'SHOP_NOT_FOUND', 'Shop not found');
    }

    const pointsRule = PointsRuleSchema.parse(shopConfig.pointsRuleJson);
    const thresholds = TierThresholdsSchema.parse(shopConfig.tierThresholdsJson);

    const pointsToAward =
      pointsRule.mode === 'per_amount' && input.purchaseAmount !== undefined
        ? Math.max(1, Math.floor(input.purchaseAmount * pointsRule.pointsPerCurrencyUnit))
        : pointsRule.pointsPerVisit;

    return withTenantContext(shopId, async (tx) => {
      const existing = await tx.pointsLedger.findUnique({
        where: { shopId_idempotencyKey: { shopId, idempotencyKey: input.idempotencyKey } },
      });
      if (existing) {
        return { ledgerEntry: existing, idempotentReplay: true };
      }

      const consumed = await tx.$executeRaw`
        UPDATE qr_tokens
        SET used_at = NOW()
        WHERE jti = ${payload.jti}
          AND shop_id = ${shopId}::uuid
          AND type = 'earn'
          AND used_at IS NULL
          AND expires_at > NOW()
      `;
      if (consumed === 0) {
        throw new AppError(409, 'QR_ALREADY_USED_OR_EXPIRED', 'QR token was already used or expired');
      }

      const locked = await lockMembershipRow(tx, shopId, payload.sub);
      const newBalance = locked.points_balance + pointsToAward;
      const newLifetime = locked.lifetime_points + pointsToAward;
      const newTier = computeTier(newLifetime, thresholds);

      await tx.membership.update({
        where: { id: locked.id },
        data: {
          pointsBalance: newBalance,
          lifetimePoints: newLifetime,
          tier: newTier,
        },
      });

      const ledgerEntry = await tx.pointsLedger.create({
        data: {
          shopId,
          membershipId: locked.id,
          delta: pointsToAward,
          balanceAfter: newBalance,
          type: 'earn',
          staffUserId,
          idempotencyKey: input.idempotencyKey,
        },
      });

      return { ledgerEntry, idempotentReplay: false };
    });
  },

  async scanRedeem(
    shopId: string,
    staffUserId: string,
    input: { qrToken: string; idempotencyKey: string },
  ) {
    let payload;
    try {
      payload = verifyQrToken(input.qrToken);
    } catch {
      throw new AppError(400, 'INVALID_QR_TOKEN', 'QR token is invalid or expired');
    }

    if (payload.type !== 'redeem' || payload.shopId !== shopId || !payload.rewardId) {
      throw new AppError(403, 'QR_SHOP_MISMATCH', 'QR token does not belong to this shop or type');
    }

    return withTenantContext(shopId, async (tx) => {
      const existing = await tx.pointsLedger.findUnique({
        where: { shopId_idempotencyKey: { shopId, idempotencyKey: input.idempotencyKey } },
      });
      if (existing) {
        return { ledgerEntry: existing, idempotentReplay: true };
      }

      // Lock membership row FIRST to serialize concurrent redemptions
      const locked = await lockMembershipRow(tx, shopId, payload.sub);

      const reward = await tx.reward.findFirst({
        where: { id: payload.rewardId, shopId, isActive: true },
      });
      if (!reward) {
        throw new AppError(404, 'REWARD_NOT_FOUND', 'Reward not found or inactive');
      }
      if (reward.stock !== null && reward.stock <= 0) {
        throw new AppError(400, 'OUT_OF_STOCK', 'Reward is out of stock');
      }
      if (locked.points_balance < reward.pointsCost) {
        throw new AppError(400, 'INSUFFICIENT_POINTS', 'Insufficient points balance');
      }

      const consumed = await tx.$executeRaw`
        UPDATE qr_tokens
        SET used_at = NOW()
        WHERE jti = ${payload.jti}
          AND shop_id = ${shopId}::uuid
          AND type = 'redeem'
          AND used_at IS NULL
          AND expires_at > NOW()
      `;
      if (consumed === 0) {
        throw new AppError(409, 'QR_ALREADY_USED_OR_EXPIRED', 'QR token was already used or expired');
      }

      const newBalance = locked.points_balance - reward.pointsCost;
      await tx.membership.update({
        where: { id: locked.id },
        data: { pointsBalance: newBalance },
      });

      if (reward.stock !== null) {
        await tx.reward.update({
          where: { id: reward.id },
          data: { stock: { decrement: 1 } },
        });
      }

      const ledgerEntry = await tx.pointsLedger.create({
        data: {
          shopId,
          membershipId: locked.id,
          delta: -reward.pointsCost,
          balanceAfter: newBalance,
          type: 'redeem',
          rewardId: reward.id,
          staffUserId,
          idempotencyKey: input.idempotencyKey,
        },
      });

      return { ledgerEntry, reward, idempotentReplay: false };
    });
  },

  async manualAdjust(
    shopId: string,
    membershipId: string,
    actor: { userId: string; role: string },
    input: { delta: number; reason: string; idempotencyKey: string },
  ) {
    const shopConfig = await loyaltyRepository.findShopConfigById(shopId);
    if (!shopConfig) {
      throw new AppError(404, 'SHOP_NOT_FOUND', 'Shop not found');
    }
    const thresholds = TierThresholdsSchema.parse(shopConfig.tierThresholdsJson);

    return withTenantContext(shopId, async (tx) => {
      const existing = await tx.pointsLedger.findUnique({
        where: { shopId_idempotencyKey: { shopId, idempotencyKey: input.idempotencyKey } },
      });
      if (existing) {
        return { ledgerEntry: existing, idempotentReplay: true };
      }

      const locked = await lockMembershipRow(tx, shopId, membershipId);
      const newBalance = locked.points_balance + input.delta;
      if (newBalance < 0) {
        throw new AppError(400, 'INSUFFICIENT_POINTS', 'Adjustment would result in a negative balance');
      }

      const newLifetime =
        input.delta > 0 ? locked.lifetime_points + input.delta : locked.lifetime_points;
      const newTier = computeTier(newLifetime, thresholds);

      await tx.membership.update({
        where: { id: locked.id },
        data: {
          pointsBalance: newBalance,
          lifetimePoints: newLifetime,
          tier: newTier,
        },
      });

      const ledgerEntry = await tx.pointsLedger.create({
        data: {
          shopId,
          membershipId: locked.id,
          delta: input.delta,
          balanceAfter: newBalance,
          type: 'manual_adjust',
          reason: input.reason,
          staffUserId: actor.userId,
          idempotencyKey: input.idempotencyKey,
        },
      });

      await recordAuditLog(tx, {
        shopId,
        actorUserId: actor.userId,
        actorRole: actor.role,
        action: 'loyalty.manual_adjust',
        targetType: 'membership',
        targetId: locked.id,
        metadata: { delta: input.delta, reason: input.reason, balanceAfter: newBalance },
      });

      return { ledgerEntry, idempotentReplay: false };
    });
  },
};
