import { Router, type Router as ExpressRouter } from 'express';
import { sendError, sendSuccess } from '../../lib/response.js';
import { prisma } from '../../lib/prisma.js';

export const healthRouter: ExpressRouter = Router();

healthRouter.get('/health', (_req, res) => {
  sendSuccess(res, { status: 'ok', timestamp: new Date().toISOString() });
});

healthRouter.get('/health/ready', async (_req, res) => {
  try {
    await prisma.$queryRaw`SELECT 1`;
    sendSuccess(res, { status: 'ready', database: 'connected' });
  } catch {
    sendError(res, 503, 'DATABASE_UNAVAILABLE', 'Database connection failed');
  }
});
