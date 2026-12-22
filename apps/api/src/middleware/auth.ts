import type { NextFunction, Request, Response } from 'express';
import type { ActorRole } from '@loyalty/shared';
import { prisma } from '../lib/prisma.js';
import { verifyAccessToken } from '../lib/tokens.js';
import { AppError } from './errorHandler.js';

export interface AuthContext {
  userId: string;
  role: ActorRole;
  shopId?: string;
}

declare global {
  // eslint-disable-next-line @typescript-eslint/no-namespace
  namespace Express {
    interface Request {
      auth?: AuthContext;
    }
  }
}

export async function authenticate(
  req: Request,
  _res: Response,
  next: NextFunction,
): Promise<void> {
  const header = req.headers.authorization;
  if (!header || !header.startsWith('Bearer ')) {
    next(new AppError(401, 'UNAUTHORIZED', 'Missing or invalid authorization header'));
    return;
  }

  const token = header.slice('Bearer '.length).trim();
  let payload;
  try {
    payload = verifyAccessToken(token);
  } catch {
    next(new AppError(401, 'INVALID_TOKEN', 'Access token is invalid or expired'));
    return;
  }

  const user = await prisma.user.findUnique({
    where: { id: payload.sub },
    select: { id: true, deletedAt: true },
  });

  if (!user || user.deletedAt) {
    next(new AppError(401, 'UNAUTHORIZED', 'User account is unavailable'));
    return;
  }

  req.auth = {
    userId: payload.sub,
    role: payload.role,
    shopId: payload.shopId,
  };
  next();
}

export function requireRole(...allowed: ActorRole[]) {
  return (req: Request, _res: Response, next: NextFunction): void => {
    if (!req.auth) {
      next(new AppError(401, 'UNAUTHORIZED', 'Authentication required'));
      return;
    }
    if (!allowed.includes(req.auth.role)) {
      next(new AppError(403, 'FORBIDDEN', 'Insufficient permissions for this action'));
      return;
    }
    next();
  };
}

export async function requireShopContext(
  req: Request,
  _res: Response,
  next: NextFunction,
): Promise<void> {
  if (!req.auth?.shopId) {
    next(new AppError(403, 'FORBIDDEN', 'Shop context is required'));
    return;
  }

  const shop = await prisma.shop.findUnique({
    where: { id: req.auth.shopId },
    select: { id: true, status: true },
  });

  if (!shop || shop.status !== 'active') {
    next(new AppError(403, 'SHOP_SUSPENDED', 'Shop is suspended or does not exist'));
    return;
  }

  next();
}

export const REFRESH_COOKIE_NAME = 'loyalty_refresh_token';
export const CSRF_COOKIE_NAME = 'loyalty_csrf_token';

export function requireCsrfForCookie(
  req: Request,
  _res: Response,
  next: NextFunction,
): void {
  const cookieRefresh = req.cookies?.[REFRESH_COOKIE_NAME] as string | undefined;
  if (!cookieRefresh) {
    // Mobile / non-cookie clients pass refreshToken in body and do not need CSRF
    next();
    return;
  }

  const csrfCookie = req.cookies?.[CSRF_COOKIE_NAME] as string | undefined;
  const csrfHeader = req.headers['x-csrf-token'];
  if (!csrfCookie || typeof csrfHeader !== 'string' || csrfCookie !== csrfHeader) {
    next(new AppError(403, 'CSRF_INVALID', 'Invalid or missing CSRF token'));
    return;
  }
  next();
}
