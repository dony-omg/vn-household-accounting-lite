import { describe, it, expect, vi, beforeEach } from 'vitest';
import request from 'supertest';

// ---------------------------------------------------------------------------
// Prisma mock
// ---------------------------------------------------------------------------

const mockLocation = {
  id: 'loc-1',
  businessProfileId: 'biz-1',
  name: 'Chi nhánh Hà Nội',
  address: '123 Phố Huế, Hai Bà Trưng, Hà Nội',
  managerUserId: null,
  status: 'ACTIVE',
  isDefault: true,
  createdAt: new Date(),
  updatedAt: new Date(),
};

const mockTransfer = {
  id: 'xfer-1',
  businessProfileId: 'biz-1',
  sourceLocationId: 'loc-1',
  destLocationId: 'loc-2',
  inventoryItemId: 'item-1',
  quantity: 10,
  unitCost: 50000,
  transferDate: new Date('2026-03-10'),
  notes: 'Test transfer',
  createdAt: new Date(),
  updatedAt: new Date(),
  sourceLocation: { name: 'Chi nhánh Hà Nội' },
  destLocation: { name: 'Chi nhánh HCM' },
  inventoryItem: { name: 'Sản phẩm A', code: 'SP001' },
};

const prismaMock = {
  location: {
    findMany: vi.fn().mockResolvedValue([mockLocation]),
    findUnique: vi.fn().mockResolvedValue(mockLocation),
    create: vi.fn().mockResolvedValue(mockLocation),
    update: vi.fn().mockResolvedValue(mockLocation),
    updateMany: vi.fn().mockResolvedValue({ count: 1 }),
    count: vi.fn().mockResolvedValue(1),
  },
  stockTransfer: {
    create: vi.fn().mockResolvedValue(mockTransfer),
    findMany: vi.fn().mockResolvedValue([mockTransfer]),
    count: vi.fn().mockResolvedValue(1),
  },
  transaction: {
    groupBy: vi.fn().mockResolvedValue([
      { locationId: 'loc-1', type: 'REVENUE', _sum: { totalAmount: 5000000 } },
      { locationId: 'loc-1', type: 'EXPENSE', _sum: { totalAmount: 2000000 } },
      { locationId: 'loc-2', type: 'REVENUE', _sum: { totalAmount: 3000000 } },
    ]),
  },
  $queryRaw: vi.fn().mockResolvedValue([{ '?column?': 1 }]),
  $connect: vi.fn().mockResolvedValue(undefined),
};

vi.mock('../config/database', () => ({ default: prismaMock }));

const { default: app } = await import('../app');

beforeEach(() => {
  vi.clearAllMocks();
  prismaMock.location.findMany.mockResolvedValue([mockLocation]);
  prismaMock.location.findUnique.mockResolvedValue(mockLocation);
  prismaMock.location.create.mockResolvedValue(mockLocation);
  prismaMock.location.update.mockResolvedValue(mockLocation);
  prismaMock.location.updateMany.mockResolvedValue({ count: 1 });
  prismaMock.stockTransfer.create.mockResolvedValue(mockTransfer);
  prismaMock.stockTransfer.findMany.mockResolvedValue([mockTransfer]);
  prismaMock.stockTransfer.count.mockResolvedValue(1);
  prismaMock.transaction.groupBy.mockResolvedValue([
    { locationId: 'loc-1', type: 'REVENUE', _sum: { totalAmount: 5000000 } },
    { locationId: 'loc-1', type: 'EXPENSE', _sum: { totalAmount: 2000000 } },
    { locationId: 'loc-2', type: 'REVENUE', _sum: { totalAmount: 3000000 } },
  ]);
});

// ===========================================================================
// Location CRUD
// ===========================================================================

describe('GET /api/locations', () => {
  it('returns 400 if businessProfileId missing', async () => {
    const res = await request(app).get('/api/locations');
    expect(res.status).toBe(400);
  });

  it('returns list of locations', async () => {
    const res = await request(app).get('/api/locations?businessProfileId=biz-1');
    expect(res.status).toBe(200);
    expect(Array.isArray(res.body)).toBe(true);
    expect(res.body[0].name).toBe('Chi nhánh Hà Nội');
  });
});

describe('POST /api/locations', () => {
  it('returns 400 if required fields missing', async () => {
    const res = await request(app).post('/api/locations').send({ businessProfileId: 'biz-1' });
    expect(res.status).toBe(400);
  });

  it('creates location', async () => {
    const res = await request(app).post('/api/locations').send({
      businessProfileId: 'biz-1',
      name: 'Chi nhánh Hà Nội',
      address: '123 Phố Huế, Hà Nội',
    });
    expect(res.status).toBe(201);
    expect(res.body.name).toBe('Chi nhánh Hà Nội');
  });

  it('unsets previous default when isDefault=true', async () => {
    const res = await request(app).post('/api/locations').send({
      businessProfileId: 'biz-1',
      name: 'Chi nhánh mới',
      isDefault: true,
    });
    expect(res.status).toBe(201);
    expect(prismaMock.location.updateMany).toHaveBeenCalledWith(
      expect.objectContaining({ data: { isDefault: false } }),
    );
  });
});

describe('GET /api/locations/:id', () => {
  it('returns location by id', async () => {
    const res = await request(app).get('/api/locations/loc-1');
    expect(res.status).toBe(200);
    expect(res.body.id).toBe('loc-1');
  });

  it('returns 404 for unknown location', async () => {
    prismaMock.location.findUnique.mockResolvedValue(null);
    const res = await request(app).get('/api/locations/nope');
    expect(res.status).toBe(404);
  });
});

describe('PATCH /api/locations/:id', () => {
  it('updates location', async () => {
    const updated = { ...mockLocation, name: 'Updated Name' };
    prismaMock.location.update.mockResolvedValue(updated);
    const res = await request(app).patch('/api/locations/loc-1').send({ name: 'Updated Name' });
    expect(res.status).toBe(200);
    expect(res.body.name).toBe('Updated Name');
  });

  it('returns 404 for unknown location', async () => {
    prismaMock.location.findUnique.mockResolvedValue(null);
    const res = await request(app).patch('/api/locations/nope').send({ name: 'X' });
    expect(res.status).toBe(404);
  });
});

describe('DELETE /api/locations/:id', () => {
  it('soft-deactivates location', async () => {
    const res = await request(app).delete('/api/locations/loc-1');
    expect(res.status).toBe(204);
    expect(prismaMock.location.update).toHaveBeenCalledWith(
      expect.objectContaining({ data: { status: 'INACTIVE' } }),
    );
  });

  it('returns 404 for unknown location', async () => {
    prismaMock.location.findUnique.mockResolvedValue(null);
    const res = await request(app).delete('/api/locations/nope');
    expect(res.status).toBe(404);
  });
});

// ===========================================================================
// Stock Transfers
// ===========================================================================

describe('POST /api/locations/:id/transfers', () => {
  it('returns 400 if required fields missing', async () => {
    const res = await request(app)
      .post('/api/locations/loc-1/transfers')
      .send({ businessProfileId: 'biz-1', destLocationId: 'loc-2' });
    expect(res.status).toBe(400);
  });

  it('returns 400 if source === destination', async () => {
    const res = await request(app)
      .post('/api/locations/loc-1/transfers')
      .send({
        businessProfileId: 'biz-1',
        destLocationId: 'loc-1',
        inventoryItemId: 'item-1',
        quantity: 5,
        unitCost: 50000,
      });
    expect(res.status).toBe(400);
  });

  it('returns 400 if quantity <= 0', async () => {
    const res = await request(app)
      .post('/api/locations/loc-1/transfers')
      .send({
        businessProfileId: 'biz-1',
        destLocationId: 'loc-2',
        inventoryItemId: 'item-1',
        quantity: 0,
        unitCost: 50000,
      });
    expect(res.status).toBe(400);
  });

  it('creates stock transfer', async () => {
    const res = await request(app)
      .post('/api/locations/loc-1/transfers')
      .send({
        businessProfileId: 'biz-1',
        destLocationId: 'loc-2',
        inventoryItemId: 'item-1',
        quantity: 10,
        unitCost: 50000,
        transferDate: '2026-03-10',
      });
    expect(res.status).toBe(201);
    expect(res.body.id).toBe('xfer-1');
    expect(prismaMock.stockTransfer.create).toHaveBeenCalled();
  });
});

describe('GET /api/locations/:id/transfers', () => {
  it('returns transfers for location', async () => {
    const res = await request(app).get('/api/locations/loc-1/transfers');
    expect(res.status).toBe(200);
    expect(res.body.data).toHaveLength(1);
    expect(res.body.pagination).toBeDefined();
  });
});

// ===========================================================================
// Consolidated Report
// ===========================================================================

describe('GET /api/locations/consolidated-report', () => {
  it('returns 400 if businessProfileId missing', async () => {
    const res = await request(app).get('/api/locations/consolidated-report');
    expect(res.status).toBe(400);
  });

  it('returns consolidated report across all locations', async () => {
    const res = await request(app).get('/api/locations/consolidated-report?businessProfileId=biz-1');
    expect(res.status).toBe(200);
    expect(res.body.totals).toBeDefined();
    expect(res.body.totals.totalRevenue).toBeGreaterThan(0);
    expect(res.body.locations).toBeDefined();
  });

  it('supports year/month filter', async () => {
    const res = await request(app).get(
      '/api/locations/consolidated-report?businessProfileId=biz-1&year=2026&month=3',
    );
    expect(res.status).toBe(200);
    expect(res.body.period.year).toBe(2026);
    expect(res.body.period.month).toBe(3);
  });

  it('net = revenue - expense per location', async () => {
    const res = await request(app).get('/api/locations/consolidated-report?businessProfileId=biz-1');
    expect(res.status).toBe(200);
    const loc1 = res.body.locations.find((l: { id: string }) => l.id === 'loc-1');
    if (loc1) {
      expect(loc1.net).toBe(loc1.revenue - loc1.expense);
    }
  });
});
