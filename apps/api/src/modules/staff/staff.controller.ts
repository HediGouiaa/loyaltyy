import type { Request, Response } from 'express';
import { sendSuccess } from '../../lib/response.js';
import { staffService } from './staff.service.js';

export const staffController = {
  async list(req: Request, res: Response) {
    const staff = await staffService.list(req.auth!.shopId!);
    sendSuccess(res, { staff });
  },

  async invite(req: Request, res: Response) {
    const result = await staffService.invite(
      req.auth!.shopId!,
      req.auth!.userId,
      req.body,
    );
    sendSuccess(res, result, 201);
  },

  async acceptInvite(req: Request, res: Response) {
    const result = await staffService.acceptInvite(req.body);
    sendSuccess(res, result);
  },

  async updateRole(req: Request, res: Response) {
    await staffService.updateRole(
      req.auth!.shopId!,
      String(req.params.id),
      req.body.role,
    );
    sendSuccess(res, { updated: true });
  },

  async remove(req: Request, res: Response) {
    await staffService.remove(req.auth!.shopId!, String(req.params.id));
    sendSuccess(res, { removed: true });
  },
};
