import { Router, type Router as ExpressRouter } from 'express';
import { CreateShopSchema, UpdateShopAdminSchema } from '@loyalty/shared';
import { authenticate, requireRole } from '../../middleware/auth.js';
import { validateBody } from '../../middleware/validate.js';
import { shopsController } from './shops.controller.js';

export const shopsRouter: ExpressRouter = Router();

shopsRouter.get('/shops', shopsController.listActive);
shopsRouter.get('/shops/:slug', shopsController.getBySlug);

shopsRouter.post(
  '/admin/shops',
  authenticate,
  requireRole('platform_admin'),
  validateBody(CreateShopSchema),
  shopsController.createShop,
);

shopsRouter.patch(
  '/admin/shops/:id',
  authenticate,
  requireRole('platform_admin'),
  validateBody(UpdateShopAdminSchema),
  shopsController.updateShopAdmin,
);
