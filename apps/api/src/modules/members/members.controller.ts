import type { Request, Response } from 'express';
import { sendSuccess } from '../../lib/response.js';
import { membersService } from './members.service.js';

export const membersController = {
  async join(req: Request, res: Response) {
    const result = await membersService.joinShop(req.auth!.userId, req.body.shopSlug);
    sendSuccess(res, result, 201);
  },

  async list(req: Request, res: Response) {
    const members = await membersService.listByShop(req.auth!.shopId!);
    sendSuccess(res, { members });
  },

  async getById(req: Request, res: Response) {
    const member = await membersService.getById(
      req.auth!.shopId!,
      String(req.params.id),
    );
    sendSuccess(res, { member });
  },
};
