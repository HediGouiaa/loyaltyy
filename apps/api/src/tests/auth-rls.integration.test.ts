import { randomUUID } from 'node:crypto';
import request from 'supertest';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { createApp } from '../app.js';
import { prisma, disconnectPrisma } from '../lib/prisma.js';
import { withBypassRls, withTenantContext } from '../lib/tenantContext.js';
import { hashOpaqueToken, hashPassword } from '../lib/tokens.js';

const app = createApp();
const runId = randomUUID().slice(0, 8);

let shopAId: string;
let shopBId: string;
let shopASlug: string;
let shopBSlug: string;

let ownerAToken: string;
let managerAToken: string;
let cashierAToken: string;
let customerAToken: string;
let platformAdminToken: string;

let memberBId: string;
let staffBId: string;

beforeAll(async () => {
  const passwordHash = await hashPassword('TestPass123!');
  shopASlug = `test-shop-a-${runId}`;
  shopBSlug = `test-shop-b-${runId}`;

  const adminEmail = `admin-${runId}@test.local`;
  const ownerAEmail = `owner-a-${runId}@test.local`;
  const managerAEmail = `manager-a-${runId}@test.local`;
  const cashierAEmail = `cashier-a-${runId}@test.local`;
  const ownerBEmail = `owner-b-${runId}@test.local`;
  const customerAEmail = `cust-a-${runId}@test.local`;
  const customerBEmail = `cust-b-${runId}@test.local`;

  await withBypassRls(async (tx) => {
    const shopA = await tx.shop.create({
      data: { slug: shopASlug, name: 'Test Shop A' },
    });
    const shopB = await tx.shop.create({
      data: { slug: shopBSlug, name: 'Test Shop B' },
    });
    shopAId = shopA.id;
    shopBId = shopB.id;

    await tx.user.create({
      data: {
        email: adminEmail,
        passwordHash,
        fullName: 'Platform Admin',
        platformRole: 'platform_admin',
        emailVerifiedAt: new Date(),
      },
    });

    const ownerA = await tx.user.create({
      data: { email: ownerAEmail, passwordHash, fullName: 'Owner A', emailVerifiedAt: new Date() },
    });
    const managerA = await tx.user.create({
      data: { email: managerAEmail, passwordHash, fullName: 'Manager A', emailVerifiedAt: new Date() },
    });
    const cashierA = await tx.user.create({
      data: { email: cashierAEmail, passwordHash, fullName: 'Cashier A', emailVerifiedAt: new Date() },
    });
    const ownerB = await tx.user.create({
      data: { email: ownerBEmail, passwordHash, fullName: 'Owner B', emailVerifiedAt: new Date() },
    });
    await tx.user.create({
      data: { email: customerAEmail, passwordHash, fullName: 'Customer A', emailVerifiedAt: new Date() },
    });
    const customerB = await tx.user.create({
      data: { email: customerBEmail, passwordHash, fullName: 'Customer B', emailVerifiedAt: new Date() },
    });

    await tx.shopStaff.createMany({
      data: [
        { shopId: shopAId, userId: ownerA.id, role: 'owner' },
        { shopId: shopAId, userId: managerA.id, role: 'manager' },
        { shopId: shopAId, userId: cashierA.id, role: 'cashier' },
      ],
    });

    const staffB = await tx.shopStaff.create({
      data: { shopId: shopBId, userId: ownerB.id, role: 'owner' },
    });
    staffBId = staffB.id;

    const memberB = await tx.membership.create({
      data: { shopId: shopBId, userId: customerB.id, pointsBalance: 42 },
    });
    memberBId = memberB.id;
  });

  const login = async (email: string, client: 'mobile' | 'dashboard', shopSlug?: string) => {
    const res = await request(app)
      .post('/api/v1/auth/login')
      .send({ email, password: 'TestPass123!', client, shopSlug });
    expect(res.status).toBe(200);
    return res.body.data.accessToken as string;
  };

  platformAdminToken = await login(adminEmail, 'dashboard');
  ownerAToken = await login(ownerAEmail, 'dashboard', shopASlug);
  managerAToken = await login(managerAEmail, 'dashboard', shopASlug);
  cashierAToken = await login(cashierAEmail, 'dashboard', shopASlug);
  customerAToken = await login(customerAEmail, 'mobile');
});

afterAll(async () => {
  await withBypassRls(async (tx) => {
    await tx.shop.deleteMany({ where: { id: { in: [shopAId, shopBId] } } });
    await tx.user.deleteMany({ where: { email: { contains: runId } } });
  });
  await disconnectPrisma();
});

describe('Tenant Isolation (Service + PostgreSQL RLS)', () => {
  it('Shop A cannot read or modify Shop B members or staff via API', async () => {
    const membersRes = await request(app)
      .get('/api/v1/members')
      .set('Authorization', `Bearer ${ownerAToken}`);
    expect(membersRes.status).toBe(200);
    const ids = (membersRes.body.data.members as Array<{ id: string }>).map((m) => m.id);
    expect(ids).not.toContain(memberBId);

    const memberDetailRes = await request(app)
      .get(`/api/v1/members/${memberBId}`)
      .set('Authorization', `Bearer ${ownerAToken}`);
    expect(memberDetailRes.status).toBe(404);

    const staffRes = await request(app)
      .get('/api/v1/staff')
      .set('Authorization', `Bearer ${ownerAToken}`);
    expect(staffRes.status).toBe(200);
    const staffIds = (staffRes.body.data.staff as Array<{ id: string }>).map((s) => s.id);
    expect(staffIds).not.toContain(staffBId);

    const patchStaffRes = await request(app)
      .patch(`/api/v1/staff/${staffBId}/role`)
      .set('Authorization', `Bearer ${ownerAToken}`)
      .send({ role: 'cashier' });
    expect(patchStaffRes.status).toBe(404);
  });

  it('PostgreSQL RLS blocks cross-tenant reads and writes even without WHERE shop_id', async () => {
    const visibleToShopA = await withTenantContext(shopAId, (tx) =>
      tx.membership.findMany(),
    );
    expect(visibleToShopA.some((m) => m.id === memberBId)).toBe(false);

    await expect(
      withTenantContext(shopAId, (tx) =>
        tx.reward.create({
          data: {
            shopId: shopBId,
            title: 'Cross-tenant exploit',
            pointsCost: 10,
          },
        }),
      ),
    ).rejects.toThrow();
  });
});

describe('Role-Based Access Control (RBAC)', () => {
  it('refuses customer from staff, member list, and admin endpoints', async () => {
    expect(
      (await request(app).get('/api/v1/members').set('Authorization', `Bearer ${customerAToken}`)).status,
    ).toBe(403);
    expect(
      (await request(app).get('/api/v1/staff').set('Authorization', `Bearer ${customerAToken}`)).status,
    ).toBe(403);
    expect(
      (
        await request(app)
          .post('/api/v1/admin/shops')
          .set('Authorization', `Bearer ${customerAToken}`)
          .send({ slug: `x-${runId}`, name: 'X', ownerEmail: 'x@test.local' })
      ).status,
    ).toBe(403);
  });

  it('refuses cashier from member list and staff management', async () => {
    expect(
      (await request(app).get('/api/v1/members').set('Authorization', `Bearer ${cashierAToken}`)).status,
    ).toBe(403);
    expect(
      (await request(app).get('/api/v1/staff').set('Authorization', `Bearer ${cashierAToken}`)).status,
    ).toBe(403);
  });

  it('refuses manager from staff management and platform admin routes', async () => {
    expect(
      (await request(app).get('/api/v1/members').set('Authorization', `Bearer ${managerAToken}`)).status,
    ).toBe(200);
    expect(
      (await request(app).get('/api/v1/staff').set('Authorization', `Bearer ${managerAToken}`)).status,
    ).toBe(403);
    expect(
      (
        await request(app)
          .post('/api/v1/admin/shops')
          .set('Authorization', `Bearer ${managerAToken}`)
          .send({ slug: `y-${runId}`, name: 'Y', ownerEmail: 'y@test.local' })
      ).status,
    ).toBe(403);
  });

  it('refuses owner from platform admin routes, allows platform_admin', async () => {
    expect(
      (
        await request(app)
          .post('/api/v1/admin/shops')
          .set('Authorization', `Bearer ${ownerAToken}`)
          .send({ slug: `z-${runId}`, name: 'Z', ownerEmail: 'z@test.local' })
      ).status,
    ).toBe(403);

    const created = await request(app)
      .post('/api/v1/admin/shops')
      .set('Authorization', `Bearer ${platformAdminToken}`)
      .send({ slug: `admin-created-${runId}`, name: 'Admin Created', ownerEmail: `newowner-${runId}@test.local` });
    expect(created.status).toBe(201);

    await withBypassRls((tx) =>
      tx.shop.delete({ where: { id: created.body.data.shop.id } }),
    );
  });
});

describe('Refresh Token Rotation, Reuse Detection, Expiry & CSRF', () => {
  it('rotates refresh token and revokes entire family on reuse', async () => {
    const email = `rot-${runId}@test.local`;
    const regRes = await request(app).post('/api/v1/auth/register').send({
      email,
      password: 'Password123!',
      fullName: 'Rotation User',
    });
    expect(regRes.status).toBe(201);

    const loginRes = await request(app).post('/api/v1/auth/login').send({
      email,
      password: 'Password123!',
      client: 'mobile',
    });
    expect(loginRes.status).toBe(200);
    const token1 = loginRes.body.data.refreshToken as string;

    const refresh1 = await request(app)
      .post('/api/v1/auth/refresh')
      .send({ refreshToken: token1 });
    expect(refresh1.status).toBe(200);
    const token2 = refresh1.body.data.refreshToken as string;
    expect(token2).not.toBe(token1);

    // Reuse old token1 -> must trigger reuse detection
    const reuseRes = await request(app)
      .post('/api/v1/auth/refresh')
      .send({ refreshToken: token1 });
    expect(reuseRes.status).toBe(401);
    expect(reuseRes.body.error.code).toBe('TOKEN_REUSE_DETECTED');

    // Family is revoked, so token2 must now also be rejected
    const afterReuseRes = await request(app)
      .post('/api/v1/auth/refresh')
      .send({ refreshToken: token2 });
    expect(afterReuseRes.status).toBe(401);
  });

  it('rejects expired refresh tokens', async () => {
    const user = await prisma.user.findFirstOrThrow({
      where: { email: `cust-a-${runId}@test.local` },
    });
    const rawExpired = `expired-${randomUUID()}`;
    await prisma.refreshToken.create({
      data: {
        userId: user.id,
        familyId: randomUUID(),
        tokenHash: hashOpaqueToken(rawExpired),
        expiresAt: new Date(Date.now() - 60_000),
      },
    });

    const res = await request(app)
      .post('/api/v1/auth/refresh')
      .send({ refreshToken: rawExpired });
    expect(res.status).toBe(401);
    expect(res.body.error.code).toBe('REFRESH_TOKEN_EXPIRED');
  });

  it('enforces CSRF header for dashboard cookie refresh', async () => {
    const agent = request.agent(app);
    const loginRes = await agent.post('/api/v1/auth/login').send({
      email: `owner-a-${runId}@test.local`,
      password: 'TestPass123!',
      client: 'dashboard',
      shopSlug: shopASlug,
    });
    expect(loginRes.status).toBe(200);

    const noCsrf = await agent.post('/api/v1/auth/refresh').send({});
    expect(noCsrf.status).toBe(403);
    expect(noCsrf.body.error.code).toBe('CSRF_INVALID');

    const cookies = loginRes.headers['set-cookie'] as unknown as string[];
    const csrfCookie = cookies.find((c) => c.startsWith('loyalty_csrf_token='));
    const csrfValue = csrfCookie?.split(';')[0]?.split('=')[1];

    const withCsrf = await agent
      .post('/api/v1/auth/refresh')
      .set('x-csrf-token', csrfValue ?? '')
      .send({});
    expect(withCsrf.status).toBe(200);
    expect(withCsrf.body.data.accessToken).toBeTruthy();
  });

  it('supports in-app account deletion and invalidates subsequent access', async () => {
    const email = `del-${runId}@test.local`;
    await request(app).post('/api/v1/auth/register').send({
      email,
      password: 'Password123!',
      fullName: 'Delete Me',
    });
    const loginRes = await request(app).post('/api/v1/auth/login').send({
      email,
      password: 'Password123!',
      client: 'mobile',
    });
    const accessToken = loginRes.body.data.accessToken as string;

    const delRes = await request(app)
      .delete('/api/v1/auth/me')
      .set('Authorization', `Bearer ${accessToken}`);
    expect(delRes.status).toBe(200);

    const meRes = await request(app)
      .get('/api/v1/auth/me')
      .set('Authorization', `Bearer ${accessToken}`);
    expect(meRes.status).toBe(401);
  });
});
