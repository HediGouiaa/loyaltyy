import { Router, type Router as ExpressRouter } from 'express';
import rateLimit from 'express-rate-limit';
import {
  GenerateEarnQrSchema,
  GenerateRedeemQrSchema,
  ScanEarnSchema,
  ScanRedeemSchema,
} from '@loyalty/shared';
import { sendError } from '../../lib/response.js';
import {
  authenticate,
  requireRole,
  requireShopContext,
} from '../../middleware/auth.js';
import { validateBody } from '../../middleware/validate.js';
import { loyaltyController } from './loyalty.controller.js';

export const loyaltyRouter: ExpressRouter = Router();

const scanLimiter = rateLimit({
  windowMs: 60 * 1000,
  max: 120,
  standardHeaders: true,
  legacyHeaders: false,
  skip: () => process.env.NODE_ENV === 'test',
  handler: (_req, res) => {
    sendError(res, 429, 'RATE_LIMITED', 'Too many scan requests');
  },
});

loyaltyRouter.get('/card', authenticate, requireRole('customer'), loyaltyController.getCard);
loyaltyRouter.get('/history', authenticate, requireRole('customer'), loyaltyController.getHistory);

loyaltyRouter.post(
  '/qr/earn',
  authenticate,
  requireRole('customer'),
  validateBody(GenerateEarnQrSchema),
  loyaltyController.generateEarnQr,
);

loyaltyRouter.post(
  '/qr/redeem',
  authenticate,
  requireRole('customer'),
  validateBody(GenerateRedeemQrSchema),
  loyaltyController.generateRedeemQr,
);

loyaltyRouter.post(
  '/scan/earn',
  scanLimiter,
  authenticate,
  requireRole('cashier', 'manager', 'owner'),
  requireShopContext,
  validateBody(ScanEarnSchema),
  loyaltyController.scanEarn,
);

loyaltyRouter.post(
  '/scan/redeem',
  scanLimiter,
  authenticate,
  requireRole('cashier', 'manager', 'owner'),
  requireShopContext,
  validateBody(ScanRedeemSchema),
  loyaltyController.scanRedeem,
);
