import { describe, expect, it } from 'vitest';
import request from 'supertest';
import { createApp } from './app.js';

describe('Health & Envelope', () => {
  it('GET /api/v1/health returns standard success envelope', async () => {
    process.env.DATABASE_URL ??= 'postgresql://app_user:app_password@localhost:5432/loyalty_db';
    process.env.JWT_ACCESS_SECRET ??= 'test-access-secret-at-least-32-characters-long';
    process.env.QR_TOKEN_SECRET ??= 'test-qr-secret-at-least-32-characters-long';

    const app = createApp();
    const res = await request(app).get('/api/v1/health');

    expect(res.status).toBe(200);
    expect(res.body.success).toBe(true);
    expect(res.body.data.status).toBe('ok');
  });

  it('GET /api/v1/unknown returns 404 standard error envelope', async () => {
    const app = createApp();
    const res = await request(app).get('/api/v1/unknown');

    expect(res.status).toBe(404);
    expect(res.body.success).toBe(false);
    expect(res.body.error.code).toBe('NOT_FOUND');
  });
});
