import { createHash, randomBytes } from 'node:crypto';
import argon2 from 'argon2';
import jwt from 'jsonwebtoken';
import type { ActorRole } from '@loyalty/shared';
import { getEnv } from '../config/env.js';

export interface AccessTokenPayload {
  sub: string;
  role: ActorRole;
  shopId?: string;
}

export async function hashPassword(password: string): Promise<string> {
  return argon2.hash(password, { type: argon2.argon2id });
}

export async function verifyPassword(hash: string, password: string): Promise<boolean> {
  try {
    return await argon2.verify(hash, password);
  } catch {
    return false;
  }
}

export function signAccessToken(payload: AccessTokenPayload): string {
  const env = getEnv();
  return jwt.sign(payload, env.JWT_ACCESS_SECRET, {
    expiresIn: env.JWT_ACCESS_TTL_SECONDS,
    algorithm: 'HS256',
  });
}

export function verifyAccessToken(token: string): AccessTokenPayload {
  const env = getEnv();
  const decoded = jwt.verify(token, env.JWT_ACCESS_SECRET, {
    algorithms: ['HS256'],
  }) as jwt.JwtPayload;

  if (!decoded.sub || typeof decoded.sub !== 'string' || !decoded.role) {
    throw new Error('Invalid access token payload');
  }

  return {
    sub: decoded.sub,
    role: decoded.role as ActorRole,
    shopId: typeof decoded.shopId === 'string' ? decoded.shopId : undefined,
  };
}

export function generateOpaqueToken(): string {
  return randomBytes(32).toString('base64url');
}

export function hashOpaqueToken(token: string): string {
  return createHash('sha256').update(token).digest('hex');
}
