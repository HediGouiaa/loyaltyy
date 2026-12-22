import jwt from 'jsonwebtoken';
import { getEnv } from '../config/env.js';

export interface QrTokenPayload {
  jti: string;
  sub: string; // membershipId
  shopId: string;
  type: 'earn' | 'redeem';
  rewardId?: string;
}

export function signQrToken(payload: QrTokenPayload): string {
  const env = getEnv();
  return jwt.sign(payload, env.QR_TOKEN_SECRET, {
    expiresIn: env.QR_TOKEN_TTL_SECONDS,
    algorithm: 'HS256',
  });
}

export function verifyQrToken(token: string): QrTokenPayload {
  const env = getEnv();
  const decoded = jwt.verify(token, env.QR_TOKEN_SECRET, {
    algorithms: ['HS256'],
  }) as jwt.JwtPayload;

  if (
    typeof decoded.jti !== 'string' ||
    typeof decoded.sub !== 'string' ||
    typeof decoded.shopId !== 'string' ||
    (decoded.type !== 'earn' && decoded.type !== 'redeem')
  ) {
    throw new Error('Invalid QR token payload');
  }

  return {
    jti: decoded.jti,
    sub: decoded.sub,
    shopId: decoded.shopId,
    type: decoded.type,
    rewardId: typeof decoded.rewardId === 'string' ? decoded.rewardId : undefined,
  };
}
