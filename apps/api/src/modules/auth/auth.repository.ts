import { randomUUID } from 'node:crypto';
import type { Locale } from '@loyalty/shared';
import { prisma } from '../../lib/prisma.js';
import { withBypassRls } from '../../lib/tenantContext.js';

export const authRepository = {
  findUserByEmail(email: string) {
    return prisma.user.findUnique({
      where: { email: email.toLowerCase() },
    });
  },

  findUserById(id: string) {
    return prisma.user.findUnique({
      where: { id },
      select: {
        id: true,
        email: true,
        fullName: true,
        locale: true,
        emailVerifiedAt: true,
        platformRole: true,
        deletedAt: true,
        createdAt: true,
      },
    });
  },

  createUserWithVerification(input: {
    email: string;
    passwordHash: string;
    fullName: string;
    locale: Locale;
    verificationTokenHash: string;
    verificationExpiresAt: Date;
  }) {
    return prisma.$transaction(async (tx) => {
      const user = await tx.user.create({
        data: {
          email: input.email.toLowerCase(),
          passwordHash: input.passwordHash,
          fullName: input.fullName,
          locale: input.locale,
        },
        select: {
          id: true,
          email: true,
          fullName: true,
          locale: true,
          emailVerifiedAt: true,
        },
      });

      await tx.emailVerificationToken.create({
        data: {
          userId: user.id,
          tokenHash: input.verificationTokenHash,
          expiresAt: input.verificationExpiresAt,
        },
      });

      return user;
    });
  },

  findStaffRoleForShopSlug(userId: string, shopSlug: string) {
    return withBypassRls((tx) =>
      tx.shopStaff.findFirst({
        where: {
          userId,
          shop: { slug: shopSlug, status: 'active' },
        },
        include: {
          shop: { select: { id: true, slug: true, name: true } },
        },
      }),
    );
  },

  findStaffRoleByShopId(userId: string, shopId: string) {
    return withBypassRls((tx) =>
      tx.shopStaff.findUnique({
        where: { shopId_userId: { shopId, userId } },
        include: {
          shop: { select: { id: true, status: true } },
        },
      }),
    );
  },

  createRefreshToken(input: {
    userId: string;
    shopId?: string;
    familyId?: string;
    tokenHash: string;
    expiresAt: Date;
  }) {
    return prisma.refreshToken.create({
      data: {
        userId: input.userId,
        shopId: input.shopId ?? null,
        familyId: input.familyId ?? randomUUID(),
        tokenHash: input.tokenHash,
        expiresAt: input.expiresAt,
      },
    });
  },

  findRefreshTokenByHash(tokenHash: string) {
    return prisma.refreshToken.findUnique({
      where: { tokenHash },
      include: {
        user: {
          select: { id: true, platformRole: true, deletedAt: true },
        },
      },
    });
  },

  revokeTokenFamily(familyId: string) {
    return prisma.refreshToken.updateMany({
      where: { familyId, revokedAt: null },
      data: { revokedAt: new Date() },
    });
  },

  rotateRefreshToken(input: {
    oldTokenId: string;
    userId: string;
    shopId: string | null;
    familyId: string;
    newTokenHash: string;
    expiresAt: Date;
  }) {
    return prisma.$transaction(async (tx) => {
      const next = await tx.refreshToken.create({
        data: {
          userId: input.userId,
          shopId: input.shopId,
          familyId: input.familyId,
          tokenHash: input.newTokenHash,
          expiresAt: input.expiresAt,
        },
      });

      await tx.refreshToken.update({
        where: { id: input.oldTokenId },
        data: {
          revokedAt: new Date(),
          replacedById: next.id,
        },
      });

      return next;
    });
  },

  findVerificationToken(tokenHash: string) {
    return prisma.emailVerificationToken.findUnique({
      where: { tokenHash },
    });
  },

  markEmailVerified(tokenId: string, userId: string) {
    const now = new Date();
    return prisma.$transaction([
      prisma.emailVerificationToken.update({
        where: { id: tokenId },
        data: { usedAt: now },
      }),
      prisma.user.update({
        where: { id: userId },
        data: { emailVerifiedAt: now },
      }),
    ]);
  },

  createPasswordResetToken(input: {
    userId: string;
    tokenHash: string;
    expiresAt: Date;
  }) {
    return prisma.passwordResetToken.create({
      data: input,
    });
  },

  findPasswordResetToken(tokenHash: string) {
    return prisma.passwordResetToken.findUnique({
      where: { tokenHash },
    });
  },

  resetPasswordAndRevokeTokens(tokenId: string, userId: string, passwordHash: string) {
    const now = new Date();
    return prisma.$transaction([
      prisma.passwordResetToken.update({
        where: { id: tokenId },
        data: { usedAt: now },
      }),
      prisma.user.update({
        where: { id: userId },
        data: { passwordHash },
      }),
      prisma.refreshToken.updateMany({
        where: { userId, revokedAt: null },
        data: { revokedAt: now },
      }),
    ]);
  },

  softDeleteUser(userId: string) {
    const now = new Date();
    return prisma.$transaction([
      prisma.user.update({
        where: { id: userId },
        data: {
          deletedAt: now,
          email: `deleted-${userId}@deleted.local`,
          fullName: 'Deleted User',
          passwordHash: 'deleted',
        },
      }),
      prisma.refreshToken.updateMany({
        where: { userId, revokedAt: null },
        data: { revokedAt: now },
      }),
    ]);
  },
};
