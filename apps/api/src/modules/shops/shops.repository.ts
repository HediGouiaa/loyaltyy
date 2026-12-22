import { prisma } from '../../lib/prisma.js';
import { withBypassRls } from '../../lib/tenantContext.js';

export const shopsRepository = {
  listActive() {
    return prisma.shop.findMany({
      where: { status: 'active' },
      select: {
        id: true,
        slug: true,
        name: true,
        logoUrl: true,
        primaryColor: true,
        secondaryColor: true,
      },
      orderBy: { name: 'asc' },
    });
  },

  findActiveBySlug(slug: string) {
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

  findBySlug(slug: string) {
    return prisma.shop.findUnique({ where: { slug } });
  },

  findById(id: string) {
    return prisma.shop.findUnique({ where: { id } });
  },

  createShopWithOwnerInvite(input: {
    slug: string;
    name: string;
    primaryColor?: string;
    secondaryColor?: string;
    ownerEmail: string;
    inviteTokenHash: string;
    inviteExpiresAt: Date;
    createdBy: string;
  }) {
    return withBypassRls(async (tx) => {
      const shop = await tx.shop.create({
        data: {
          slug: input.slug,
          name: input.name,
          primaryColor: input.primaryColor ?? '#6F4E37',
          secondaryColor: input.secondaryColor ?? '#D2B48C',
        },
      });

      const invite = await tx.staffInvitation.create({
        data: {
          shopId: shop.id,
          email: input.ownerEmail.toLowerCase(),
          role: 'owner',
          tokenHash: input.inviteTokenHash,
          expiresAt: input.inviteExpiresAt,
          createdBy: input.createdBy,
        },
      });

      return { shop, invite };
    });
  },

  updateAdmin(
    id: string,
    data: {
      name?: string;
      status?: 'active' | 'suspended';
      primaryColor?: string;
      secondaryColor?: string;
      logoUrl?: string | null;
    },
  ) {
    return prisma.shop.update({
      where: { id },
      data,
    });
  },
};
