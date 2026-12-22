import type { NextFunction, Request, Response } from 'express';
import { Router, type Router as ExpressRouter } from 'express';
import { CreateRewardSchema, UpdateRewardSchema } from '@loyalty/shared';
import {
  authenticate,
  requireRole,
  requireShopContext,
} from '../../middleware/auth.js';
import { validateBody } from '../../middleware/validate.js';
import { rewardsController } from './rewards.controller.js';

export const rewardsRouter: ExpressRouter = Router();

async function optionalAuthenticate(req: Request, res: Response, next: NextFunction) {
  if (req.headers.authorization?.startsWith('Bearer ')) {
    await authenticate(req, res, next);
    return;
  }
  next();
}

rewardsRouter.get('/', optionalAuthenticate, rewardsController.list);

rewardsRouter.post(
  '/',
  authenticate,
  requireRole('owner', 'manager'),
  requireShopContext,
  validateBody(CreateRewardSchema),
  rewardsController.create,
);

rewardsRouter.patch(
  '/:id',
  authenticate,
  requireRole('owner', 'manager'),
  requireShopContext,
  validateBody(UpdateRewardSchema),
  rewardsController.update,
);

rewardsRouter.delete(
  '/:id',
  authenticate,
  requireRole('owner', 'manager'),
  requireShopContext,
  rewardsController.remove,
);
