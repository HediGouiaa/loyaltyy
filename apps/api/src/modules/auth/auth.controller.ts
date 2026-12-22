import type { Request, Response } from 'express';
import { getEnv } from '../../config/env.js';
import { sendSuccess } from '../../lib/response.js';
import { generateOpaqueToken } from '../../lib/tokens.js';
import { CSRF_COOKIE_NAME, REFRESH_COOKIE_NAME } from '../../middleware/auth.js';
import { AppError } from '../../middleware/errorHandler.js';
import { authService } from './auth.service.js';

function setDashboardCookies(res: Response, refreshToken: string) {
  const isProd = getEnv().NODE_ENV === 'production';
  const maxAgeMs = getEnv().REFRESH_TOKEN_TTL_DAYS * 24 * 60 * 60 * 1000;

  res.cookie(REFRESH_COOKIE_NAME, refreshToken, {
    httpOnly: true,
    secure: isProd,
    sameSite: 'lax',
    path: '/api/v1/auth',
    maxAge: maxAgeMs,
  });

  res.cookie(CSRF_COOKIE_NAME, generateOpaqueToken(), {
    httpOnly: false,
    secure: isProd,
    sameSite: 'lax',
    path: '/',
    maxAge: maxAgeMs,
  });
}

function clearDashboardCookies(res: Response) {
  res.clearCookie(REFRESH_COOKIE_NAME, { path: '/api/v1/auth' });
  res.clearCookie(CSRF_COOKIE_NAME, { path: '/' });
}

export const authController = {
  async register(req: Request, res: Response) {
    const result = await authService.register(req.body);
    sendSuccess(res, result, 201);
  },

  async login(req: Request, res: Response) {
    const result = await authService.login(req.body);
    if (req.body.client === 'dashboard') {
      setDashboardCookies(res, result.refreshToken);
      sendSuccess(res, {
        accessToken: result.accessToken,
        user: result.user,
      });
      return;
    }
    sendSuccess(res, result);
  },

  async refresh(req: Request, res: Response) {
    const cookieToken = req.cookies?.[REFRESH_COOKIE_NAME] as string | undefined;
    const bodyToken = req.body?.refreshToken as string | undefined;
    const token = cookieToken ?? bodyToken;

    if (!token) {
      throw new AppError(401, 'MISSING_REFRESH_TOKEN', 'Refresh token is required');
    }

    const result = await authService.refresh(token);
    if (cookieToken) {
      setDashboardCookies(res, result.refreshToken);
      sendSuccess(res, { accessToken: result.accessToken });
      return;
    }
    sendSuccess(res, result);
  },

  async logout(req: Request, res: Response) {
    const cookieToken = req.cookies?.[REFRESH_COOKIE_NAME] as string | undefined;
    const bodyToken = req.body?.refreshToken as string | undefined;
    await authService.logout(cookieToken ?? bodyToken);
    if (cookieToken) {
      clearDashboardCookies(res);
    }
    sendSuccess(res, { loggedOut: true });
  },

  async verifyEmail(req: Request, res: Response) {
    await authService.verifyEmail(req.body.token);
    sendSuccess(res, { verified: true });
  },

  async forgotPassword(req: Request, res: Response) {
    await authService.forgotPassword(req.body.email);
    sendSuccess(res, { sent: true });
  },

  async resetPassword(req: Request, res: Response) {
    await authService.resetPassword(req.body.token, req.body.newPassword);
    sendSuccess(res, { reset: true });
  },

  async me(req: Request, res: Response) {
    const user = await authService.getMe(req.auth!.userId);
    sendSuccess(res, { user, context: req.auth });
  },

  async deleteMe(req: Request, res: Response) {
    await authService.deleteMe(req.auth!.userId);
    clearDashboardCookies(res);
    sendSuccess(res, { deleted: true });
  },
};
