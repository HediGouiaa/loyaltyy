import type { StaffRole } from '@loyalty/shared';
import { withBypassRls, withTenantContext } from '../../lib/tenantContext.js';

export const staffRepository = {
  listByShop(shopId: string) {
    return withTenantContext(shopId, (tx) =>
      tx.shopStaff.findMany({
        where: { shopId },
        include: {
          user: { select: { id: true, email: true, fullName: true } },
        },
        orderBy: { createdAt: 'asc' },
      }),
    );
  },

  createInvitation(
    shopId: string,
    input: {
      email: string;
      role: StaffRole;
      tokenHash: string;
      expiresAt: Date;
      createdBy: string;
    },
  ) {
    return withTenantContext(shopId, (tx) =>
      tx.staffInvitation.create({
        data: {
          shopId,
          email: input.email.toLowerCase(),
          role: input.role,
          tokenHash: input.tokenHash,
          expiresAt: input.expiresAt,
          createdBy: input.createdBy,
        },
      }),
    );
  },

  findInvitationByHash(tokenHash: string) {
    return withBypassRls((tx) =>
      tx.staffInvitation.findUnique({
        where: { tokenHash },
        include: { shop: { select: { id: true, slug: true, name: true, status: true } } },
      }),
    );
  },

  acceptInvitation(input: {
    invitationId: string;
    shopId: string;
    email: string;
    role: StaffRole;
    invitedBy: string;
    fullName?: string;
    passwordHash?: string;
  }) {
    return withBypassRls(async (tx) => {
      let user = await tx.user.findUnique({ where: { email: input.email.toLowerCase() } });
      if (!user) {
        if (!input.passwordHash || !input.fullName) {
          throw new Error('NEW_USER_DETAILS_REQUIRED');
        }
        user = await tx.user.create({
          data: {
            email: input.email.toLowerCase(),
            fullName: input.fullName,
            passwordHash: input.passwordHash,
            emailVerifiedAt: new Date(),
          },
        });
      }

      const staff = await tx.shopStaff.upsert({
        where: { shopId_userId: { shopId: input.shopId, userId: user.id } },
        update: { role: input.role },
        create: {
          shopId: input.shopId,
          userId: user.id,
          role: input.role,
          invitedBy: input.invitedBy,
        },
      });

      await tx.staffInvitation.update({
        where: { id: input.invitationId },
        data: { acceptedAt: new Date() },
      });

      return staff;
    });
  },

  updateRole(shopId: string, staffId: string, role: StaffRole) {
    return withTenantContext(shopId, (tx) =>
      tx.shopStaff.updateMany({
        where: { id: staffId, shopId },
        data: { role },
      }),
    );
  },

  remove(shopId: string, staffId: string) {
    return withTenantContext(shopId, (tx) =>
      tx.shopStaff.deleteMany({
        where: { id: staffId, shopId },
      }),
    );
  },
};
