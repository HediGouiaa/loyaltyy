import { sendMail } from '../../lib/mailer.js';
import { generateOpaqueToken, hashOpaqueToken } from '../../lib/tokens.js';
import { AppError } from '../../middleware/errorHandler.js';
import { shopsRepository } from './shops.repository.js';

export const shopsService = {
  listActive() {
    return shopsRepository.listActive();
  },

  async getActiveBySlug(slug: string) {
    const shop = await shopsRepository.findActiveBySlug(slug);
    if (!shop) {
      throw new AppError(404, 'SHOP_NOT_FOUND', 'Shop not found');
    }
    return shop;
  },

  async createShop(
    actorUserId: string,
    input: {
      slug: string;
      name: string;
      primaryColor?: string;
      secondaryColor?: string;
      ownerEmail: string;
    },
  ) {
    const existing = await shopsRepository.findBySlug(input.slug);
    if (existing) {
      throw new AppError(409, 'SLUG_EXISTS', 'A shop with this slug already exists');
    }

    const rawInviteToken = generateOpaqueToken();
    const { shop } = await shopsRepository.createShopWithOwnerInvite({
      slug: input.slug,
      name: input.name,
      primaryColor: input.primaryColor,
      secondaryColor: input.secondaryColor,
      ownerEmail: input.ownerEmail,
      inviteTokenHash: hashOpaqueToken(rawInviteToken),
      inviteExpiresAt: new Date(Date.now() + 7 * 24 * 60 * 60 * 1000),
      createdBy: actorUserId,
    });

    await sendMail({
      to: input.ownerEmail,
      subject: `You are invited as owner of ${shop.name}`,
      text: `Accept your owner invitation with token: ${rawInviteToken}`,
    });

    return { shop };
  },

  async updateShopAdmin(
    id: string,
    input: {
      name?: string;
      status?: 'active' | 'suspended';
      primaryColor?: string;
      secondaryColor?: string;
      logoUrl?: string | null;
    },
  ) {
    const existing = await shopsRepository.findById(id);
    if (!existing) {
      throw new AppError(404, 'SHOP_NOT_FOUND', 'Shop not found');
    }
    return shopsRepository.updateAdmin(id, input);
  },
};
