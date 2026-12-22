import { Router, type Router as ExpressRouter } from 'express';
import rateLimit from 'express-rate-limit';
import {
  ForgotPasswordSchema,
  LoginSchema,
  RefreshSchema,
  RegisterSchema,
  ResetPasswordSchema,
  VerifyEmailSchema,
} from '@loyalty/shared';
import { sendError } from '../../lib/response.js';
import { authenticate, requireCsrfForCookie } from '../../middleware/auth.js';
import { validateBody } from '../../middleware/validate.js';
import { authController } from './auth.controller.js';

export const authRouter: ExpressRouter = Router();

const authLimiter = rateLimit({
  windowMs: 15 * 60 * 1000,
  max: 30,
  standardHeaders: true,
  legacyHeaders: false,
  skip: () => process.env.NODE_ENV === 'test',
  handler: (_req, res) => {
    sendError(res, 429, 'RATE_LIMITED', 'Too many authentication attempts');
  },
});

authRouter.post('/register', authLimiter, validateBody(RegisterSchema), authController.register);
authRouter.post('/login', authLimiter, validateBody(LoginSchema), authController.login);
authRouter.post('/refresh', authLimiter, requireCsrfForCookie, validateBody(RefreshSchema), authController.refresh);
authRouter.post('/logout', requireCsrfForCookie, authController.logout);
authRouter.post('/verify-email', authLimiter, validateBody(VerifyEmailSchema), authController.verifyEmail);
authRouter.post('/forgot-password', authLimiter, validateBody(ForgotPasswordSchema), authController.forgotPassword);
authRouter.post('/reset-password', authLimiter, validateBody(ResetPasswordSchema), authController.resetPassword);
authRouter.get('/me', authenticate, authController.me);
authRouter.delete('/me', authenticate, authController.deleteMe);
