import type { ActorRole, Locale } from '@loyalty/shared';
import { getEnv } from '../../config/env.js';
import { sendMail } from '../../lib/mailer.js';
import {
  generateOpaqueToken,
  hashOpaqueToken,
  hashPassword,
  signAccessToken,
  verifyPassword,
} from '../../lib/tokens.js';
import { AppError } from '../../middleware/errorHandler.js';
import { authRepository } from './auth.repository.js';

function refreshExpiryDate(): Date {
  const days = getEnv().REFRESH_TOKEN_TTL_DAYS;
  return new Date(Date.now() + days * 24 * 60 * 60 * 1000);
}

export const authService = {
  async register(input: {
    email: string;
    password: string;
    fullName: string;
    locale: Locale;
  }) {
    const existing = await authRepository.findUserByEmail(input.email);
    if (existing) {
      throw new AppError(409, 'EMAIL_EXISTS', 'An account with this email already exists');
    }

    const passwordHash = await hashPassword(input.password);
    const rawToken = generateOpaqueToken();
    const user = await authRepository.createUserWithVerification({
      email: input.email,
      passwordHash,
      fullName: input.fullName,
      locale: input.locale,
      verificationTokenHash: hashOpaqueToken(rawToken),
      verificationExpiresAt: new Date(Date.now() + 24 * 60 * 60 * 1000),
    });

    await sendMail({
      to: user.email,
      subject: 'Verify your email',
      text: `Your verification token is: ${rawToken}`,
    });

    return { user };
  },

  async login(input: {
    email: string;
    password: string;
    client: 'mobile' | 'dashboard';
    shopSlug?: string;
  }) {
    const user = await authRepository.findUserByEmail(input.email);
    if (!user || user.deletedAt) {
      throw new AppError(401, 'INVALID_CREDENTIALS', 'Invalid email or password');
    }

    const valid = await verifyPassword(user.passwordHash, input.password);
    if (!valid) {
      throw new AppError(401, 'INVALID_CREDENTIALS', 'Invalid email or password');
    }

    let role: ActorRole = 'customer';
    let shopId: string | undefined;

    if (input.client === 'dashboard') {
      if (user.platformRole === 'platform_admin' && !input.shopSlug) {
        role = 'platform_admin';
      } else if (input.shopSlug) {
        const staff = await authRepository.findStaffRoleForShopSlug(user.id, input.shopSlug);
        if (!staff) {
          throw new AppError(403, 'FORBIDDEN', 'You do not have staff access to this shop');
        }
        role = staff.role;
        shopId = staff.shopId;
      } else {
        throw new AppError(400, 'SHOP_SLUG_REQUIRED', 'shopSlug is required for staff dashboard login');
      }
    } else if (user.platformRole === 'platform_admin') {
      role = 'platform_admin';
    }

    const accessToken = signAccessToken({ sub: user.id, role, shopId });
    const rawRefreshToken = generateOpaqueToken();
    await authRepository.createRefreshToken({
      userId: user.id,
      shopId,
      tokenHash: hashOpaqueToken(rawRefreshToken),
      expiresAt: refreshExpiryDate(),
    });

    return {
      accessToken,
      refreshToken: rawRefreshToken,
      user: {
        id: user.id,
        email: user.email,
        fullName: user.fullName,
        locale: user.locale,
        role,
        shopId: shopId ?? null,
      },
    };
  },

  async refresh(rawRefreshToken: string) {
    const tokenHash = hashOpaqueToken(rawRefreshToken);
    const stored = await authRepository.findRefreshTokenByHash(tokenHash);
    if (!stored || stored.user.deletedAt) {
      throw new AppError(401, 'INVALID_REFRESH_TOKEN', 'Invalid refresh token');
    }

    if (stored.revokedAt || stored.replacedById) {
      await authRepository.revokeTokenFamily(stored.familyId);
      throw new AppError(401, 'TOKEN_REUSE_DETECTED', 'Refresh token reuse detected; session revoked');
    }

    if (stored.expiresAt <= new Date()) {
      throw new AppError(401, 'REFRESH_TOKEN_EXPIRED', 'Refresh token expired');
    }

    let role: ActorRole = 'customer';
    if (stored.shopId) {
      const staff = await authRepository.findStaffRoleByShopId(stored.userId, stored.shopId);
      if (!staff || staff.shop.status !== 'active') {
        await authRepository.revokeTokenFamily(stored.familyId);
        throw new AppError(403, 'FORBIDDEN', 'Staff access revoked or shop suspended');
      }
      role = staff.role;
    } else if (stored.user.platformRole === 'platform_admin') {
      role = 'platform_admin';
    }

    const nextRawRefresh = generateOpaqueToken();
    await authRepository.rotateRefreshToken({
      oldTokenId: stored.id,
      userId: stored.userId,
      shopId: stored.shopId,
      familyId: stored.familyId,
      newTokenHash: hashOpaqueToken(nextRawRefresh),
      expiresAt: refreshExpiryDate(),
    });

    const accessToken = signAccessToken({
      sub: stored.userId,
      role,
      shopId: stored.shopId ?? undefined,
    });

    return { accessToken, refreshToken: nextRawRefresh };
  },

  async logout(rawRefreshToken?: string) {
    if (!rawRefreshToken) return;
    const stored = await authRepository.findRefreshTokenByHash(
      hashOpaqueToken(rawRefreshToken),
    );
    if (stored) {
      await authRepository.revokeTokenFamily(stored.familyId);
    }
  },

  async verifyEmail(rawToken: string) {
    const record = await authRepository.findVerificationToken(hashOpaqueToken(rawToken));
    if (!record || record.usedAt || record.expiresAt <= new Date()) {
      throw new AppError(400, 'INVALID_TOKEN', 'Verification token is invalid or expired');
    }
    await authRepository.markEmailVerified(record.id, record.userId);
  },

  async forgotPassword(email: string) {
    const user = await authRepository.findUserByEmail(email);
    if (!user || user.deletedAt) return;

    const rawToken = generateOpaqueToken();
    await authRepository.createPasswordResetToken({
      userId: user.id,
      tokenHash: hashOpaqueToken(rawToken),
      expiresAt: new Date(Date.now() + 60 * 60 * 1000),
    });

    await sendMail({
      to: user.email,
      subject: 'Password reset',
      text: `Your password reset token is: ${rawToken}`,
    });
  },

  async resetPassword(rawToken: string, newPassword: string) {
    const record = await authRepository.findPasswordResetToken(hashOpaqueToken(rawToken));
    if (!record || record.usedAt || record.expiresAt <= new Date()) {
      throw new AppError(400, 'INVALID_TOKEN', 'Password reset token is invalid or expired');
    }
    const passwordHash = await hashPassword(newPassword);
    await authRepository.resetPasswordAndRevokeTokens(record.id, record.userId, passwordHash);
  },

  async getMe(userId: string) {
    const user = await authRepository.findUserById(userId);
    if (!user || user.deletedAt) {
      throw new AppError(404, 'NOT_FOUND', 'User not found');
    }
    return user;
  },

  async deleteMe(userId: string) {
    await authRepository.softDeleteUser(userId);
  },
};
