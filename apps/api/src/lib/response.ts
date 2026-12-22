import type { Response } from 'express';
import type { ApiError, ApiSuccess } from '@loyalty/shared';

export function sendSuccess<T>(
  res: Response,
  data: T,
  statusCode = 200,
  meta?: Record<string, unknown>,
): void {
  const body: ApiSuccess<T> = meta ? { success: true, data, meta } : { success: true, data };
  res.status(statusCode).json(body);
}

export function sendError(
  res: Response,
  statusCode: number,
  code: string,
  message: string,
  details?: unknown,
): void {
  const body: ApiError = {
    success: false,
    error: details !== undefined ? { code, message, details } : { code, message },
  };
  res.status(statusCode).json(body);
}
