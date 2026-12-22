import express, { type Express } from 'express';
import cookieParser from 'cookie-parser';
import cors from 'cors';
import helmet from 'helmet';
import rateLimit from 'express-rate-limit';
import { getEnv } from './config/env.js';
import { errorHandler } from './middleware/errorHandler.js';
import { sendError } from './lib/response.js';
import { healthRouter } from './modules/health/health.routes.js';
import { authRouter } from './modules/auth/auth.routes.js';
import { shopsRouter } from './modules/shops/shops.routes.js';
import { staffRouter } from './modules/staff/staff.routes.js';
import { membersRouter } from './modules/members/members.routes.js';

export function createApp(): Express {
  const env = getEnv();
  const app = express();

  app.use(helmet());
  app.use(
    cors({
      origin: env.CORS_ORIGINS,
      credentials: true,
    }),
  );
  app.use(express.json({ limit: '1mb' }));
  app.use(cookieParser());

  app.use(
    rateLimit({
      windowMs: 15 * 60 * 1000,
      max: 300,
      standardHeaders: true,
      legacyHeaders: false,
      skip: () => env.NODE_ENV === 'test',
      handler: (_req, res) => {
        sendError(res, 429, 'RATE_LIMITED', 'Too many requests, please try again later.');
      },
    }),
  );

  app.use('/api/v1', healthRouter);
  app.use('/api/v1/auth', authRouter);
  app.use('/api/v1', shopsRouter);
  app.use('/api/v1/staff', staffRouter);
  app.use('/api/v1/members', membersRouter);

  app.use((_req, res) => {
    sendError(res, 404, 'NOT_FOUND', 'Route not found');
  });

  app.use(errorHandler);

  return app;
}
