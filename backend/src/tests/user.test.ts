import { describe, it, expect, vi, beforeEach } from 'vitest';
import request from 'supertest';
import jwt from 'jsonwebtoken';

// ---------------------------------------------------------------------------
// Mock Prisma before importing app
// ---------------------------------------------------------------------------

const mockUser = {
  id: 'user-1',
  businessProfileId: 'biz-1',
  username: 'owner1',
  passwordHash: '$2a$10$somehashedpassword', // placeholder; replaced in specific tests
  role: 'OWNER',
  isActive: true,
  lastActivityAt: null,
  createdAt: new Date(),
  updatedAt: new Date(),
};

const mockStaff = {
  ...mockUser,
  id: 'user-2',
  username: 'staff1',
  role: 'STAFF',
};

const prismaMock = {
  user: {
    findMany: vi.fn(),
    findFirst: vi.fn(),
    findUnique: vi.fn(),
    create: vi.fn(),
    update: vi.fn(),
    count: vi.fn(),
  },
  activityLog: {
    findMany: vi.fn(),
    count: vi.fn(),
    create: vi.fn().mockResolvedValue({}),
  },
  $queryRaw: vi.fn().mockResolvedValue([{ '?column?': 1 }]),
  $connect: vi.fn().mockResolvedValue(undefined),
  $disconnect: vi.fn().mockResolvedValue(undefined),
};

vi.mock('../config/database', () => ({ default: prismaMock }));
// Mock bcrypt so tests don't slow down on real hashing
vi.mock('bcryptjs', () => ({
  default: {
    hash: vi.fn().mockResolvedValue('$2a$10$mockhash'),
    compare: vi.fn(),
  },
}));

const { default: app } = await import('../app');
import bcrypt from 'bcryptjs';

const BASE = '/api/businesses/biz-1/users';
const JWT_SECRET = 'hkd-dev-secret-change-in-production';

function makeToken(role: 'OWNER' | 'STAFF', userId = 'user-1') {
  return jwt.sign(
    { userId, businessProfileId: 'biz-1', role, username: 'testuser' },
    JWT_SECRET,
    { expiresIn: '30m' },
  );
}

const ownerToken = makeToken('OWNER');
const staffToken = makeToken('STAFF', 'user-2');

// ---------------------------------------------------------------------------
// Login
// ---------------------------------------------------------------------------
describe('POST /businesses/:businessId/users/login', () => {
  beforeEach(() => vi.clearAllMocks());

  it('returns JWT on valid credentials', async () => {
    prismaMock.user.findFirst.mockResolvedValue(mockUser);
    vi.mocked(bcrypt.compare).mockResolvedValue(true as never);
    prismaMock.user.update.mockResolvedValue(mockUser);

    const res = await request(app).post(`${BASE}/login`).send({ username: 'owner1', password: 'secret123' });

    expect(res.status).toBe(200);
    expect(res.body.data.token).toBeDefined();
    expect(res.body.data.user.role).toBe('OWNER');
  });

  it('returns 401 for wrong password', async () => {
    prismaMock.user.findFirst.mockResolvedValue(mockUser);
    vi.mocked(bcrypt.compare).mockResolvedValue(false as never);

    const res = await request(app).post(`${BASE}/login`).send({ username: 'owner1', password: 'wrong' });

    expect(res.status).toBe(401);
  });

  it('returns 401 for unknown user', async () => {
    prismaMock.user.findFirst.mockResolvedValue(null);

    const res = await request(app).post(`${BASE}/login`).send({ username: 'nobody', password: 'pass' });

    expect(res.status).toBe(401);
  });

  it('returns 401 for deactivated user', async () => {
    prismaMock.user.findFirst.mockResolvedValue({ ...mockUser, isActive: false });

    const res = await request(app).post(`${BASE}/login`).send({ username: 'owner1', password: 'secret123' });

    expect(res.status).toBe(401);
  });

  it('returns 400 if credentials missing', async () => {
    const res = await request(app).post(`${BASE}/login`).send({ username: 'owner1' });
    expect(res.status).toBe(400);
  });
});

// ---------------------------------------------------------------------------
// List Users (Owner only)
// ---------------------------------------------------------------------------
describe('GET /businesses/:businessId/users', () => {
  beforeEach(() => vi.clearAllMocks());

  it('returns user list for owner', async () => {
    prismaMock.user.findMany.mockResolvedValue([mockUser, mockStaff]);

    const res = await request(app)
      .get(BASE)
      .set('Authorization', `Bearer ${ownerToken}`);

    expect(res.status).toBe(200);
    expect(res.body.data).toHaveLength(2);
  });

  it('returns 403 for staff', async () => {
    const res = await request(app)
      .get(BASE)
      .set('Authorization', `Bearer ${staffToken}`);

    expect(res.status).toBe(403);
  });

  it('returns 401 without token', async () => {
    const res = await request(app).get(BASE);
    expect(res.status).toBe(401);
  });
});

// ---------------------------------------------------------------------------
// Create User (Owner only, US-6.1)
// ---------------------------------------------------------------------------
describe('POST /businesses/:businessId/users', () => {
  beforeEach(() => vi.clearAllMocks());

  const validBody = { username: 'newstaff', password: 'password123', role: 'STAFF' };

  it('creates a staff user and returns 201', async () => {
    prismaMock.user.count.mockResolvedValue(0);
    prismaMock.user.findFirst.mockResolvedValue(null); // no duplicate
    prismaMock.user.create.mockResolvedValue({ id: 'user-3', username: 'newstaff', role: 'STAFF', isActive: true, createdAt: new Date() });

    const res = await request(app)
      .post(BASE)
      .set('Authorization', `Bearer ${ownerToken}`)
      .send(validBody);

    expect(res.status).toBe(201);
    expect(res.body.data.username).toBe('newstaff');
  });

  it('returns 422 when max staff limit reached', async () => {
    prismaMock.user.count.mockResolvedValue(10);

    const res = await request(app)
      .post(BASE)
      .set('Authorization', `Bearer ${ownerToken}`)
      .send(validBody);

    expect(res.status).toBe(422);
    expect(res.body.message).toMatch(/Maximum 10 staff/);
  });

  it('returns 409 on duplicate username', async () => {
    prismaMock.user.count.mockResolvedValue(0);
    prismaMock.user.findFirst.mockResolvedValue(mockStaff); // duplicate

    const res = await request(app)
      .post(BASE)
      .set('Authorization', `Bearer ${ownerToken}`)
      .send(validBody);

    expect(res.status).toBe(409);
  });

  it('returns 400 for short password', async () => {
    const res = await request(app)
      .post(BASE)
      .set('Authorization', `Bearer ${ownerToken}`)
      .send({ ...validBody, password: 'short' });

    expect(res.status).toBe(400);
  });

  it('returns 403 if caller is staff', async () => {
    const res = await request(app)
      .post(BASE)
      .set('Authorization', `Bearer ${staffToken}`)
      .send(validBody);

    expect(res.status).toBe(403);
  });
});

// ---------------------------------------------------------------------------
// Deactivate User (US-6.3)
// ---------------------------------------------------------------------------
describe('PATCH /businesses/:businessId/users/:userId', () => {
  beforeEach(() => vi.clearAllMocks());

  it('deactivates a user', async () => {
    prismaMock.user.findFirst.mockResolvedValue(mockStaff);
    prismaMock.user.update.mockResolvedValue({ ...mockStaff, isActive: false });

    const res = await request(app)
      .patch(`${BASE}/user-2`)
      .set('Authorization', `Bearer ${ownerToken}`)
      .send({ isActive: false });

    expect(res.status).toBe(200);
    expect(res.body.data.isActive).toBe(false);
  });

  it('returns 422 when trying to deactivate own account', async () => {
    prismaMock.user.findFirst.mockResolvedValue(mockUser);

    const res = await request(app)
      .patch(`${BASE}/user-1`) // same as ownerToken userId
      .set('Authorization', `Bearer ${ownerToken}`)
      .send({ isActive: false });

    expect(res.status).toBe(422);
  });

  it('returns 404 when user not found', async () => {
    prismaMock.user.findFirst.mockResolvedValue(null);

    const res = await request(app)
      .patch(`${BASE}/user-999`)
      .set('Authorization', `Bearer ${ownerToken}`)
      .send({ isActive: false });

    expect(res.status).toBe(404);
  });
});

// ---------------------------------------------------------------------------
// Change Password (US-6.5)
// ---------------------------------------------------------------------------
describe('POST /businesses/:businessId/users/me/change-password', () => {
  beforeEach(() => vi.clearAllMocks());

  it('changes password with valid current password', async () => {
    prismaMock.user.findFirst.mockResolvedValue(mockUser);
    vi.mocked(bcrypt.compare).mockResolvedValue(true as never);
    prismaMock.user.update.mockResolvedValue(mockUser);

    const res = await request(app)
      .post(`${BASE}/me/change-password`)
      .set('Authorization', `Bearer ${ownerToken}`)
      .send({ currentPassword: 'oldpassword', newPassword: 'newpassword123' });

    expect(res.status).toBe(200);
    expect(res.body.data.message).toMatch(/Password changed/);
  });

  it('returns 401 for wrong current password', async () => {
    prismaMock.user.findFirst.mockResolvedValue(mockUser);
    vi.mocked(bcrypt.compare).mockResolvedValue(false as never);

    const res = await request(app)
      .post(`${BASE}/me/change-password`)
      .set('Authorization', `Bearer ${ownerToken}`)
      .send({ currentPassword: 'wrong', newPassword: 'newpassword123' });

    expect(res.status).toBe(401);
  });

  it('returns 400 for short new password', async () => {
    const res = await request(app)
      .post(`${BASE}/me/change-password`)
      .set('Authorization', `Bearer ${ownerToken}`)
      .send({ currentPassword: 'oldpassword', newPassword: 'short' });

    expect(res.status).toBe(400);
  });

  it('works for staff too', async () => {
    prismaMock.user.findFirst.mockResolvedValue(mockStaff);
    vi.mocked(bcrypt.compare).mockResolvedValue(true as never);
    prismaMock.user.update.mockResolvedValue(mockStaff);

    const res = await request(app)
      .post(`${BASE}/me/change-password`)
      .set('Authorization', `Bearer ${staffToken}`)
      .send({ currentPassword: 'oldpassword', newPassword: 'newpassword123' });

    expect(res.status).toBe(200);
  });
});

// ---------------------------------------------------------------------------
// Activity Log (US-6.4)
// ---------------------------------------------------------------------------
describe('GET /businesses/:businessId/users/activity-log', () => {
  beforeEach(() => vi.clearAllMocks());

  it('returns activity logs for owner', async () => {
    const mockLog = {
      id: 'log-1',
      businessProfileId: 'biz-1',
      userId: 'user-1',
      action: 'CREATE',
      entityType: 'TRANSACTION',
      entityId: 'tx-1',
      details: {},
      createdAt: new Date(),
      user: { id: 'user-1', username: 'owner1', role: 'OWNER' },
    };
    prismaMock.activityLog.findMany.mockResolvedValue([mockLog]);
    prismaMock.activityLog.count.mockResolvedValue(1);

    const res = await request(app)
      .get(`${BASE}/activity-log`)
      .set('Authorization', `Bearer ${ownerToken}`);

    expect(res.status).toBe(200);
    expect(res.body.data).toHaveLength(1);
    expect(res.body.meta.total).toBe(1);
  });

  it('returns 403 for staff', async () => {
    const res = await request(app)
      .get(`${BASE}/activity-log`)
      .set('Authorization', `Bearer ${staffToken}`);

    expect(res.status).toBe(403);
  });
});

// ---------------------------------------------------------------------------
// Auth middleware edge cases
// ---------------------------------------------------------------------------
describe('Authentication middleware', () => {
  it('returns 401 for expired token', async () => {
    const expired = jwt.sign(
      { userId: 'user-1', businessProfileId: 'biz-1', role: 'OWNER', username: 'owner1' },
      JWT_SECRET,
      { expiresIn: '-1s' }, // already expired
    );

    const res = await request(app)
      .get(BASE)
      .set('Authorization', `Bearer ${expired}`);

    expect(res.status).toBe(401);
  });

  it('returns 401 for malformed token', async () => {
    const res = await request(app)
      .get(BASE)
      .set('Authorization', 'Bearer not-a-jwt');

    expect(res.status).toBe(401);
  });

  it('returns 403 when token businessId does not match route', async () => {
    const res = await request(app)
      .get('/api/businesses/other-biz/users')
      .set('Authorization', `Bearer ${ownerToken}`);

    expect(res.status).toBe(403);
  });
});
