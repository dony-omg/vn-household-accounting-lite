import { describe, it, expect, vi, beforeEach } from 'vitest';
import request from 'supertest';

// ---------------------------------------------------------------------------
// Mock Prisma before importing app
// ---------------------------------------------------------------------------
const mockBusiness = {
  id: 'biz-1',
  taxCode: '0123456789',
  businessName: 'Tạp Hóa Lan',
  ownerName: 'Nguyễn Thị Lan',
  address: '123 Lê Lợi, TP.HCM',
  phone: '0901234567',
  email: 'lan@example.com',
  businessType: 'trading',
  vatMethod: 'DIRECT',
  defaultVatRate: 10,
  createdAt: new Date(),
  updatedAt: new Date(),
};

const prismaMock = {
  businessProfile: {
    create: vi.fn(),
    findUnique: vi.fn(),
    findMany: vi.fn(),
    update: vi.fn(),
  },
  $queryRaw: vi.fn().mockResolvedValue([{ '?column?': 1 }]),
  $connect: vi.fn().mockResolvedValue(undefined),
  $disconnect: vi.fn().mockResolvedValue(undefined),
};

vi.mock('../config/database', () => ({ default: prismaMock }));

const { default: app } = await import('../app');

const BASE = '/api/businesses';

// ---------------------------------------------------------------------------
// listBusinesses
// ---------------------------------------------------------------------------
describe('GET /businesses', () => {
  beforeEach(() => vi.clearAllMocks());

  it('returns list of businesses', async () => {
    prismaMock.businessProfile.findMany.mockResolvedValue([mockBusiness]);

    const res = await request(app).get(BASE);

    expect(res.status).toBe(200);
    expect(res.body.data).toHaveLength(1);
    expect(res.body.data[0].businessName).toBe('Tạp Hóa Lan');
  });

  it('returns empty array when no businesses', async () => {
    prismaMock.businessProfile.findMany.mockResolvedValue([]);

    const res = await request(app).get(BASE);

    expect(res.status).toBe(200);
    expect(res.body.data).toHaveLength(0);
  });
});

// ---------------------------------------------------------------------------
// createBusiness
// ---------------------------------------------------------------------------
describe('POST /businesses', () => {
  beforeEach(() => vi.clearAllMocks());

  const validBody = {
    taxCode: '0123456789',
    businessName: 'Tạp Hóa Lan',
    ownerName: 'Nguyễn Thị Lan',
    address: '123 Lê Lợi, TP.HCM',
    phone: '0901234567',
    businessType: 'trading',
  };

  it('creates a business and returns 201', async () => {
    prismaMock.businessProfile.create.mockResolvedValue(mockBusiness);

    const res = await request(app).post(BASE).send(validBody);

    expect(res.status).toBe(201);
    expect(res.body.data.taxCode).toBe('0123456789');
  });

  it('returns 400 when required fields are missing', async () => {
    const res = await request(app).post(BASE).send({ taxCode: '0123456789' });

    expect(res.status).toBe(400);
  });

  it('creates business with optional vatMethod and defaultVatRate', async () => {
    prismaMock.businessProfile.create.mockResolvedValue(mockBusiness);

    const res = await request(app)
      .post(BASE)
      .send({ ...validBody, vatMethod: 'DEDUCTION', defaultVatRate: 10 });

    expect(res.status).toBe(201);
    expect(prismaMock.businessProfile.create).toHaveBeenCalledWith(
      expect.objectContaining({
        data: expect.objectContaining({ vatMethod: 'DEDUCTION', defaultVatRate: 10 }),
      }),
    );
  });

  it('creates business without optional email', async () => {
    prismaMock.businessProfile.create.mockResolvedValue({ ...mockBusiness, email: null });

    const res = await request(app).post(BASE).send(validBody);

    expect(res.status).toBe(201);
  });
});

// ---------------------------------------------------------------------------
// getBusiness
// ---------------------------------------------------------------------------
describe('GET /businesses/:businessId', () => {
  beforeEach(() => vi.clearAllMocks());

  it('returns business by id', async () => {
    prismaMock.businessProfile.findUnique.mockResolvedValue(mockBusiness);

    const res = await request(app).get(`${BASE}/biz-1`);

    expect(res.status).toBe(200);
    expect(res.body.data.id).toBe('biz-1');
  });

  it('returns 404 when business not found', async () => {
    prismaMock.businessProfile.findUnique.mockResolvedValue(null);

    const res = await request(app).get(`${BASE}/nonexistent`);

    expect(res.status).toBe(404);
  });
});

// ---------------------------------------------------------------------------
// updateBusiness
// ---------------------------------------------------------------------------
describe('PATCH /businesses/:businessId', () => {
  beforeEach(() => vi.clearAllMocks());

  it('updates business name and returns 200', async () => {
    const updated = { ...mockBusiness, businessName: 'Tạp Hóa Lan Mới' };
    prismaMock.businessProfile.update.mockResolvedValue(updated);

    const res = await request(app)
      .patch(`${BASE}/biz-1`)
      .send({ businessName: 'Tạp Hóa Lan Mới' });

    expect(res.status).toBe(200);
    expect(res.body.data.businessName).toBe('Tạp Hóa Lan Mới');
  });

  it('updates vatMethod', async () => {
    prismaMock.businessProfile.update.mockResolvedValue({ ...mockBusiness, vatMethod: 'DEDUCTION' });

    const res = await request(app).patch(`${BASE}/biz-1`).send({ vatMethod: 'DEDUCTION' });

    expect(res.status).toBe(200);
    expect(res.body.data.vatMethod).toBe('DEDUCTION');
  });
});
