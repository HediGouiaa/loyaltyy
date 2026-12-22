import type { Request, Response } from 'express';
import { sendSuccess } from '../../lib/response.js';
import { shopsService } from './shops.service.js';

export const shopsController = {
  async listActive(_req: Request, res: Response) {
    const shops = await shopsService.listActive();
    sendSuccess(res, { shops });
  },

  async getBySlug(req: Request, res: Response) {
    const shop = await shopsService.getActiveBySlug(String(req.params.slug));
    sendSuccess(res, { shop });
  },

  async createShop(req: Request, res: Response) {
    const result = await shopsService.createShop(req.auth!.userId, req.body);
    sendSuccess(res, result, 201);
  },

  async updateShopAdmin(req: Request, res: Response) {
    const shop = await shopsService.updateShopAdmin(String(req.params.id), req.body);
    sendSuccess(res, { shop });
  },
};
