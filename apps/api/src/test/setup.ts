process.env.NODE_ENV ??= 'test';
process.env.DATABASE_URL ??= 'postgresql://app_user:app_password@localhost:55432/loyalty_db?schema=public';
process.env.JWT_ACCESS_SECRET ??= 'test-access-secret-at-least-32-characters-long';
process.env.QR_TOKEN_SECRET ??= 'test-qr-secret-at-least-32-characters-long';
