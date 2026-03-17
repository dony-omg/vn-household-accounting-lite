import { describe, it, expect, vi, beforeEach } from 'vitest';
import request from 'supertest';

// ---------------------------------------------------------------------------
// Mock Prisma before importing app
// ---------------------------------------------------------------------------
const mockCategory = {
  id: 'cat-1',
  businessProfileId: 'biz-1',
  name: 'Doanh thu bán hàng',
  type: 'REVENUE',
  description: 'Revenue from product sales',
  isActive: true,
  createdAt: new Date(),
  updatedAt: new Date(),
};

const prismaMock = {
  transactionCategory: {
    findMany: vi.fn(),
    findFirst: vi.fn(),
    create: vi.fn(),
    update: vi.fn(),
  },
  $queryRaw: vi.fn().mockResolvedValue([{ '?column?': 1 }]),
  $connect: vi.fn().mockResolvedValue(undefined),
  $disconnect: vi.fn().mockResolvedValue(undefined),
};

vi.mock('../config/database', () => ({ default: prismaMock }));

const { default: app } = await import('../app');

const BASE = '/api/businesses/biz-1/categories';

// ---------------------------------------------------------------------------
// listCategories
// ---------------------------------------------------------------------------
describe('GET /businesses/:businessId/categories', () => {
  beforeEach(() => vi.clearAllMocks());

  it('returns list of active categories', async () => {
    prismaMock.transactionCategory.findMany.mockResolvedValue([mockCategory]);

    const res = await request(app).get(BASE);

    expect(res.status).toBe(200);
    expect(res.body.data).toHaveLength(1);
    expect(res.body.data[0].name).toBe('Doanh thu bán hàng');
  });

  it('filters by type when type query param is provided', async () => {
    prismaMock.transactionCategory.findMany.mockResolvedValue([mockCategory]);

    const res = await request(app).get(`${BASE}?type=REVENUE`);

    expect(res.status).toBe(200);
    expect(prismaMock.transactionCategory.findMany).toHaveBeenCalledWith(
      expect.objectContaining({
        where: expect.objectContaining({ type: 'REVENUE' }),
      }),
    );
  });

  it('returns empty array when no categories', async () => {
    prismaMock.transactionCategory.findMany.mockResolvedValue([]);

    const res = await request(app).get(BASE);

    expect(res.status).toBe(200);
    expect(res.body.data).toHaveLength(0);
  });
});

// ---------------------------------------------------------------------------
// createCategory
// ---------------------------------------------------------------------------
describe('POST /businesses/:businessId/categories', () => {
  beforeEach(() => vi.clearAllMocks());

  it('creates a REVENUE category and returns 201', async () => {
    prismaMock.transactionCategory.create.mockResolvedValue(mockCategory);

    const res = await request(app).post(BASE).send({ name: 'Doanh thu bán hàng', type: 'REVENUE' });

    expect(res.status).toBe(201);
    expect(res.body.data.type).toBe('REVENUE');
  });

  it('creates an EXPENSE category', async () => {
    const expenseCat = { ...mockCategory, type: 'EXPENSE', name: 'Chi phí nhập hàng' };
    prismaMock.transactionCategory.create.mockResolvedValue(expenseCat);

    const res = await request(app)
      .post(BASE)
      .send({ name: 'Chi phí nhập hàng', type: 'EXPENSE', description: 'Purchase cost' });

    expect(res.status).toBe(201);
    expect(res.body.data.type).toBe('EXPENSE');
  });

  it('returns 400 when name is missing', async () => {
    const res = await request(app).post(BASE).send({ type: 'REVENUE' });

    expect(res.status).toBe(400);
  });

  it('returns 400 when type is missing', async () => {
    const res = await request(app).post(BASE).send({ name: 'Doanh thu' });

    expect(res.status).toBe(400);
  });

  it('returns 400 for invalid type value', async () => {
    const res = await request(app).post(BASE).send({ name: 'Doanh thu', type: 'INVALID' });

    expect(res.status).toBe(400);
  });
});

// ---------------------------------------------------------------------------
// updateCategory
// ---------------------------------------------------------------------------
describe('PATCH /businesses/:businessId/categories/:categoryId', () => {
  beforeEach(() => vi.clearAllMocks());

  it('updates category name and returns 200', async () => {
    prismaMock.transactionCategory.findFirst.mockResolvedValue(mockCategory);
    prismaMock.transactionCategory.update.mockResolvedValue({ ...mockCategory, name: 'Updated Name' });

    const res = await request(app).patch(`${BASE}/cat-1`).send({ name: 'Updated Name' });

    expect(res.status).toBe(200);
    expect(res.body.data.name).toBe('Updated Name');
  });

  it('returns 404 when category not found', async () => {
    prismaMock.transactionCategory.findFirst.mockResolvedValue(null);

    const res = await request(app).patch(`${BASE}/cat-999`).send({ name: 'X' });

    expect(res.status).toBe(404);
  });

  it('can deactivate category via isActive flag', async () => {
    prismaMock.transactionCategory.findFirst.mockResolvedValue(mockCategory);
    prismaMock.transactionCategory.update.mockResolvedValue({ ...mockCategory, isActive: false });

    const res = await request(app).patch(`${BASE}/cat-1`).send({ isActive: false });

    expect(res.status).toBe(200);
    expect(res.body.data.isActive).toBe(false);
  });
});

// ---------------------------------------------------------------------------
// deleteCategory (soft delete)
// ---------------------------------------------------------------------------
describe('DELETE /businesses/:businessId/categories/:categoryId', () => {
  beforeEach(() => vi.clearAllMocks());

  it('soft-deletes category and returns 204', async () => {
    prismaMock.transactionCategory.findFirst.mockResolvedValue(mockCategory);
    prismaMock.transactionCategory.update.mockResolvedValue({ ...mockCategory, isActive: false });

    const res = await request(app).delete(`${BASE}/cat-1`);

    expect(res.status).toBe(204);
    expect(prismaMock.transactionCategory.update).toHaveBeenCalledWith(
      expect.objectContaining({ data: { isActive: false } }),
    );
  });

  it('returns 404 when category not found', async () => {
    prismaMock.transactionCategory.findFirst.mockResolvedValue(null);

    const res = await request(app).delete(`${BASE}/cat-999`);

    expect(res.status).toBe(404);
  });
});
