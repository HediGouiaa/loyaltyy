import type { Request, Response } from 'express';
import { sendSuccess } from '../../lib/response.js';
import { AppError } from '../../middleware/errorHandler.js';
import { rewardsService } from './rewards.service.js';

export const rewardsController = {
  async list(req: Request, res: Response) {
    const shopSlug = typeof req.query.shopSlug === 'string' ? req.query.shopSlug : undefined;
    if (shopSlug) {
      const rewards = await rewardsService.listForCustomer(shopSlug);
      sendSuccess(res, { rewards });
      return;
    }

    if (req.auth?.shopId) {
      const rewards = await rewardsService.listForStaff(req.auth.shopId);
      sendSuccess(res, { rewards });
      return;
    }

    throw new AppError(400, 'SHOP_SLUG_REQUIRED', 'shopSlug query parameter is required');
  },

  async create(req: Request, res: Response) {
    const reward = await rewardsService.create(
      req.auth!.shopId!,
      { userId: req.auth!.userId, role: req.auth!.role },
      req.body,
    );
    sendSuccess(res, { reward }, 201);
  },

  async update(req: Request, res: Response) {
    await rewardsService.update(
      req.auth!.shopId!,
      String(req.params.id),
      { userId: req.auth!.userId, role: req.auth!.role },
      req.body,
    );
    sendSuccess(res, { updated: true });
  },

  async remove(req: Request, res: Response) {
    await rewardsService.remove(
      req.auth!.shopId!,
      String(req.params.id),
      { userId: req.auth!.userId, role: req.auth!.role },
    );
    sendSuccess(res, { removed: true });
  },
};
