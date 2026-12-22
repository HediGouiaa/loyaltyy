import type { StaffRole } from '@loyalty/shared';
import { sendMail } from '../../lib/mailer.js';
import { generateOpaqueToken, hashOpaqueToken, hashPassword } from '../../lib/tokens.js';
import { AppError } from '../../middleware/errorHandler.js';
import { staffRepository } from './staff.repository.js';

export const staffService = {
  list(shopId: string) {
    return staffRepository.listByShop(shopId);
  },

  async invite(
    shopId: string,
    actorUserId: string,
    input: { email: string; role: StaffRole },
  ) {
    const rawToken = generateOpaqueToken();
    const invitation = await staffRepository.createInvitation(shopId, {
      email: input.email,
      role: input.role,
      tokenHash: hashOpaqueToken(rawToken),
      expiresAt: new Date(Date.now() + 7 * 24 * 60 * 60 * 1000),
      createdBy: actorUserId,
    });

    await sendMail({
      to: input.email,
      subject: `Staff invitation (${input.role})`,
      text: `Accept your staff invitation with token: ${rawToken}`,
    });

    return { invitationId: invitation.id };
  },

  async acceptInvite(input: {
    token: string;
    fullName?: string;
    password?: string;
  }) {
    const invite = await staffRepository.findInvitationByHash(hashOpaqueToken(input.token));
    if (!invite || invite.acceptedAt || invite.expiresAt <= new Date()) {
      throw new AppError(400, 'INVALID_INVITE', 'Invitation is invalid or expired');
    }
    if (invite.shop.status !== 'active') {
      throw new AppError(403, 'SHOP_SUSPENDED', 'Shop is suspended');
    }

    const passwordHash = input.password ? await hashPassword(input.password) : undefined;
    try {
      const staff = await staffRepository.acceptInvitation({
        invitationId: invite.id,
        shopId: invite.shopId,
        email: invite.email,
        role: invite.role,
        invitedBy: invite.createdBy,
        fullName: input.fullName,
        passwordHash,
      });
      return { staff, shopSlug: invite.shop.slug };
    } catch (err) {
      if (err instanceof Error && err.message === 'NEW_USER_DETAILS_REQUIRED') {
        throw new AppError(
          400,
          'NEW_USER_DETAILS_REQUIRED',
          'fullName and password are required for new accounts',
        );
      }
      throw err;
    }
  },

  async updateRole(shopId: string, staffId: string, role: StaffRole) {
    const res = await staffRepository.updateRole(shopId, staffId, role);
    if (res.count === 0) {
      throw new AppError(404, 'STAFF_NOT_FOUND', 'Staff member not found in this shop');
    }
  },

  async remove(shopId: string, staffId: string) {
    const res = await staffRepository.remove(shopId, staffId);
    if (res.count === 0) {
      throw new AppError(404, 'STAFF_NOT_FOUND', 'Staff member not found in this shop');
    }
  },
};
