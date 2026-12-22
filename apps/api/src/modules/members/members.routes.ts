import { Router, type Router as ExpressRouter } from 'express';
import { JoinShopSchema } from '@loyalty/shared';
import {
  authenticate,
  requireRole,
  requireShopContext,
} from '../../middleware/auth.js';
import { validateBody } from '../../middleware/validate.js';
import { membersController } from './members.controller.js';

export const membersRouter: ExpressRouter = Router();

membersRouter.post(
  '/join',
  authenticate,
  requireRole('customer'),
  validateBody(JoinShopSchema),
  membersController.join,
);

membersRouter.get(
  '/',
  authenticate,
  requireRole('owner', 'manager'),
  requireShopContext,
  membersController.list,
);

membersRouter.get(
  '/:id',
  authenticate,
  requireRole('owner', 'manager'),
  requireShopContext,
  membersController.getById,
);
