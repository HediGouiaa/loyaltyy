import { AppError } from '../../middleware/errorHandler.js';
import { rewardsRepository } from './rewards.repository.js';

export const rewardsService = {
  async listForCustomer(shopSlug: string) {
    const shop = await rewardsRepository.findActiveShopBySlug(shopSlug);
    if (!shop) {
      throw new AppError(404, 'SHOP_NOT_FOUND', 'Shop not found');
    }
    return rewardsRepository.listByShop(shop.id, true);
  },

  listForStaff(shopId: string) {
    return rewardsRepository.listByShop(shopId, false);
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
    return rewardsRepository.create(shopId, actor, input);
  },

  async update(
    shopId: string,
    rewardId: string,
    actor: { userId: string; role: string },
    input: {
      title?: string;
      description?: string | null;
      pointsCost?: number;
      imageUrl?: string | null;
      isActive?: boolean;
      stock?: number | null;
    },
  ) {
    const res = await rewardsRepository.update(shopId, rewardId, actor, input);
    if (res.count === 0) {
      throw new AppError(404, 'REWARD_NOT_FOUND', 'Reward not found in this shop');
    }
  },

  async remove(
    shopId: string,
    rewardId: string,
    actor: { userId: string; role: string },
  ) {
    const res = await rewardsRepository.remove(shopId, rewardId, actor);
    if (res.count === 0) {
      throw new AppError(404, 'REWARD_NOT_FOUND', 'Reward not found in this shop');
    }
  },
};
