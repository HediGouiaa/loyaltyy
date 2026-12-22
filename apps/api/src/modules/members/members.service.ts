import { AppError } from '../../middleware/errorHandler.js';
import { membersRepository } from './members.repository.js';

export const membersService = {
  async joinShop(userId: string, shopSlug: string) {
    const shop = await membersRepository.findActiveShopBySlug(shopSlug);
    if (!shop) {
      throw new AppError(404, 'SHOP_NOT_FOUND', 'Shop not found or suspended');
    }
    const membership = await membersRepository.upsertMembership(shop.id, userId);
    return { membership, shop };
  },

  listByShop(shopId: string) {
    return membersRepository.listByShop(shopId);
  },

  async getById(shopId: string, memberId: string) {
    const member = await membersRepository.findByIdInShop(shopId, memberId);
    if (!member) {
      throw new AppError(404, 'MEMBER_NOT_FOUND', 'Member not found in this shop');
    }
    return member;
  },
};
