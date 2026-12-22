import type { Request, Response } from 'express';
import { sendSuccess } from '../../lib/response.js';
import { AppError } from '../../middleware/errorHandler.js';
import { loyaltyService } from './loyalty.service.js';

export const loyaltyController = {
  async getCard(req: Request, res: Response) {
    const shopSlug = typeof req.query.shopSlug === 'string' ? req.query.shopSlug : '';
    if (!shopSlug) {
      throw new AppError(400, 'SHOP_SLUG_REQUIRED', 'shopSlug query parameter is required');
    }
    const result = await loyaltyService.getCard(req.auth!.userId, shopSlug);
    sendSuccess(res, result);
  },

  async getHistory(req: Request, res: Response) {
    const shopSlug = typeof req.query.shopSlug === 'string' ? req.query.shopSlug : '';
    if (!shopSlug) {
      throw new AppError(400, 'SHOP_SLUG_REQUIRED', 'shopSlug query parameter is required');
    }
    const entries = await loyaltyService.getHistory(req.auth!.userId, shopSlug);
    sendSuccess(res, { entries });
  },

  async generateEarnQr(req: Request, res: Response) {
    const result = await loyaltyService.generateEarnQr(req.auth!.userId, req.body.shopSlug);
    sendSuccess(res, result);
  },

  async generateRedeemQr(req: Request, res: Response) {
    const result = await loyaltyService.generateRedeemQr(
      req.auth!.userId,
      req.body.shopSlug,
      req.body.rewardId,
    );
    sendSuccess(res, result);
  },

  async scanEarn(req: Request, res: Response) {
    const result = await loyaltyService.scanEarn(
      req.auth!.shopId!,
      req.auth!.userId,
      req.body,
    );
    sendSuccess(res, result);
  },

  async scanRedeem(req: Request, res: Response) {
    const result = await loyaltyService.scanRedeem(
      req.auth!.shopId!,
      req.auth!.userId,
      req.body,
    );
    sendSuccess(res, result);
  },
};
