import { Router, type Router as ExpressRouter } from 'express';
import {
  AcceptInviteSchema,
  InviteStaffSchema,
  UpdateStaffRoleSchema,
} from '@loyalty/shared';
import {
  authenticate,
  requireRole,
  requireShopContext,
} from '../../middleware/auth.js';
import { validateBody } from '../../middleware/validate.js';
import { staffController } from './staff.controller.js';

export const staffRouter: ExpressRouter = Router();

staffRouter.post(
  '/accept-invite',
  validateBody(AcceptInviteSchema),
  staffController.acceptInvite,
);

staffRouter.get(
  '/',
  authenticate,
  requireRole('owner'),
  requireShopContext,
  staffController.list,
);

staffRouter.post(
  '/invite',
  authenticate,
  requireRole('owner'),
  requireShopContext,
  validateBody(InviteStaffSchema),
  staffController.invite,
);

staffRouter.patch(
  '/:id/role',
  authenticate,
  requireRole('owner'),
  requireShopContext,
  validateBody(UpdateStaffRoleSchema),
  staffController.updateRole,
);

staffRouter.delete(
  '/:id',
  authenticate,
  requireRole('owner'),
  requireShopContext,
  staffController.remove,
);
