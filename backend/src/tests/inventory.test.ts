import { describe, it, expect, vi, beforeEach } from 'vitest';
import request from 'supertest';

// ---------------------------------------------------------------------------
// Mock Prisma before importing app
// ---------------------------------------------------------------------------
const mockItem = {
  id: 'item-1',
  businessProfileId: 'biz-1',
  code: 'SKU-001',
  name: 'Widget A',
  unit: 'cái',
  costPrice: 50000,
  sellingPrice: 80000,
  currentStock: 100,
  minimumStock: 10,
  vatRate: 10,
  description: 'Test product',
  isActive: true,
  createdAt: new Date(),
  updatedAt: new Date(),
};

const mockMovement = {
  id: 'mov-1',
  inventoryItemId: 'item-1',
  transactionId: null,
  type: 'PURCHASE',
  quantity: 50,
  unitCost: 50000,
  totalCost: 2500000,
  stockBefore: 50,
  stockAfter: 100,
  reference: 'PO-001',
  date: new Date('2026-03-01T00:00:00.000Z'),
  notes: null,
  createdAt: new Date(),
  updatedAt: new Date(),
};

const prismaMock = {
  inventoryItem: {
    findMany: vi.fn(),
    findFirst: vi.fn(),
    create: vi.fn(),
    update: vi.fn(),
  },
  inventoryMovement: {
    findMany: vi.fn(),
    create: vi.fn(),
  },
  transaction: {
    create: vi.fn(),
  },
  account: {
    update: vi.fn(),
  },
  taxPeriod: {
    update: vi.fn(),
  },
  $transaction: vi.fn(),
  $queryRaw: vi.fn().mockResolvedValue([{ '?column?': 1 }]),
  $connect: vi.fn().mockResolvedValue(undefined),
  $disconnect: vi.fn().mockResolvedValue(undefined),
};

vi.mock('../config/database', () => ({ default: prismaMock }));

const { default: app } = await import('../app');

const BASE = '/api/businesses/biz-1/inventory';

// ---------------------------------------------------------------------------
// listItems
// ---------------------------------------------------------------------------
describe('GET /businesses/:businessId/inventory', () => {
  beforeEach(() => vi.clearAllMocks());

  it('returns list of inventory items', async () => {
    prismaMock.inventoryItem.findMany.mockResolvedValue([mockItem]);

    const res = await request(app).get(BASE);

    expect(res.status).toBe(200);
    expect(res.body.data).toHaveLength(1);
    expect(res.body.data[0].code).toBe('SKU-001');
  });

  it('filters low-stock items when lowStock=true', async () => {
    // currentStock (5) <= minimumStock (10) → low stock
    const lowStockItem = { ...mockItem, currentStock: 5, minimumStock: 10 };
    const normalItem = { ...mockItem, id: 'item-2', currentStock: 50 };
    prismaMock.inventoryItem.findMany.mockResolvedValue([lowStockItem, normalItem]);

    const res = await request(app).get(`${BASE}?lowStock=true`);

    expect(res.status).toBe(200);
    expect(res.body.data).toHaveLength(1);
    expect(res.body.data[0].id).toBe('item-1');
  });
});

// ---------------------------------------------------------------------------
// getItem
// ---------------------------------------------------------------------------
describe('GET /businesses/:businessId/inventory/:itemId', () => {
  beforeEach(() => vi.clearAllMocks());

  it('returns item with recent movements', async () => {
    prismaMock.inventoryItem.findFirst.mockResolvedValue({ ...mockItem, movements: [mockMovement] });

    const res = await request(app).get(`${BASE}/item-1`);

    expect(res.status).toBe(200);
    expect(res.body.data.id).toBe('item-1');
    expect(res.body.data.movements).toHaveLength(1);
  });

  it('returns 404 when item not found', async () => {
    prismaMock.inventoryItem.findFirst.mockResolvedValue(null);

    const res = await request(app).get(`${BASE}/item-999`);

    expect(res.status).toBe(404);
  });
});

// ---------------------------------------------------------------------------
// createItem
// ---------------------------------------------------------------------------
describe('POST /businesses/:businessId/inventory', () => {
  beforeEach(() => vi.clearAllMocks());

  const validBody = {
    code: 'SKU-001',
    name: 'Widget A',
    unit: 'cái',
    costPrice: 50000,
    sellingPrice: 80000,
  };

  it('creates an item and returns 201', async () => {
    prismaMock.inventoryItem.create.mockResolvedValue(mockItem);

    const res = await request(app).post(BASE).send(validBody);

    expect(res.status).toBe(201);
    expect(res.body.data.code).toBe('SKU-001');
  });

  it('returns 400 when required fields are missing', async () => {
    const res = await request(app).post(BASE).send({ code: 'SKU-001' });

    expect(res.status).toBe(400);
  });
});

// ---------------------------------------------------------------------------
// updateItem
// ---------------------------------------------------------------------------
describe('PATCH /businesses/:businessId/inventory/:itemId', () => {
  beforeEach(() => vi.clearAllMocks());

  it('updates item fields and returns 200', async () => {
    prismaMock.inventoryItem.findFirst.mockResolvedValue(mockItem);
    prismaMock.inventoryItem.update.mockResolvedValue({ ...mockItem, sellingPrice: 90000 });

    const res = await request(app).patch(`${BASE}/item-1`).send({ sellingPrice: 90000 });

    expect(res.status).toBe(200);
    expect(res.body.data.sellingPrice).toBe(90000);
  });

  it('returns 404 when item not found', async () => {
    prismaMock.inventoryItem.findFirst.mockResolvedValue(null);

    const res = await request(app).patch(`${BASE}/item-999`).send({ sellingPrice: 90000 });

    expect(res.status).toBe(404);
  });
});

// ---------------------------------------------------------------------------
// deleteItem (soft delete)
// ---------------------------------------------------------------------------
describe('DELETE /businesses/:businessId/inventory/:itemId', () => {
  beforeEach(() => vi.clearAllMocks());

  it('soft-deletes item and returns 204', async () => {
    prismaMock.inventoryItem.findFirst.mockResolvedValue(mockItem);
    prismaMock.inventoryItem.update.mockResolvedValue({ ...mockItem, isActive: false });

    const res = await request(app).delete(`${BASE}/item-1`);

    expect(res.status).toBe(204);
    expect(prismaMock.inventoryItem.update).toHaveBeenCalledWith(
      expect.objectContaining({ data: { isActive: false } }),
    );
  });

  it('returns 404 when item not found', async () => {
    prismaMock.inventoryItem.findFirst.mockResolvedValue(null);

    const res = await request(app).delete(`${BASE}/item-999`);

    expect(res.status).toBe(404);
  });
});

// ---------------------------------------------------------------------------
// createMovement — PURCHASE with WAC update
// ---------------------------------------------------------------------------
describe('POST /businesses/:businessId/inventory/:itemId/movements', () => {
  beforeEach(() => vi.clearAllMocks());

  it('creates a PURCHASE movement and returns 201', async () => {
    prismaMock.inventoryItem.findFirst.mockResolvedValue(mockItem);
    prismaMock.$transaction.mockImplementation(async (fn: (trx: typeof prismaMock) => Promise<unknown>) =>
      fn(prismaMock),
    );
    prismaMock.inventoryItem.update.mockResolvedValue({ ...mockItem, currentStock: 150 });
    prismaMock.inventoryMovement.create.mockResolvedValue(mockMovement);

    const res = await request(app)
      .post(`${BASE}/item-1/movements`)
      .send({ type: 'PURCHASE', quantity: 50, unitCost: 50000, date: '2026-03-01' });

    expect(res.status).toBe(201);
    expect(res.body.data.type).toBe('PURCHASE');
  });

  it('updates costPrice with weighted average cost on PURCHASE', async () => {
    // existing: 100 units @ 50,000 → value 5,000,000
    // purchase: 100 units @ 60,000 → value 6,000,000
    // WAC = (5,000,000 + 6,000,000) / 200 = 55,000
    const baseItem = { ...mockItem, currentStock: 100, costPrice: 50000 };
    prismaMock.inventoryItem.findFirst.mockResolvedValue(baseItem);
    prismaMock.$transaction.mockImplementation(async (fn: (trx: typeof prismaMock) => Promise<unknown>) =>
      fn(prismaMock),
    );
    prismaMock.inventoryItem.update.mockResolvedValue({});
    prismaMock.inventoryMovement.create.mockResolvedValue({ ...mockMovement, unitCost: 60000, quantity: 100, stockAfter: 200 });

    await request(app)
      .post(`${BASE}/item-1/movements`)
      .send({ type: 'PURCHASE', quantity: 100, unitCost: 60000, date: '2026-03-01' });

    expect(prismaMock.inventoryItem.update).toHaveBeenCalledWith(
      expect.objectContaining({
        data: expect.objectContaining({
          costPrice: 55000,
        }),
      }),
    );
  });

  it('creates a SALE movement and decrements stock', async () => {
    prismaMock.inventoryItem.findFirst.mockResolvedValue(mockItem); // 100 in stock
    prismaMock.$transaction.mockImplementation(async (fn: (trx: typeof prismaMock) => Promise<unknown>) =>
      fn(prismaMock),
    );
    prismaMock.inventoryItem.update.mockResolvedValue({ ...mockItem, currentStock: 70 });
    prismaMock.inventoryMovement.create.mockResolvedValue({ ...mockMovement, type: 'SALE', quantity: -30, stockAfter: 70 });

    const res = await request(app)
      .post(`${BASE}/item-1/movements`)
      .send({ type: 'SALE', quantity: 30, unitCost: 50000, date: '2026-03-01' });

    expect(res.status).toBe(201);
  });

  it('returns 422 when sale quantity exceeds available stock', async () => {
    prismaMock.inventoryItem.findFirst.mockResolvedValue({ ...mockItem, currentStock: 10 });
    prismaMock.$transaction.mockImplementation(async (fn: (trx: typeof prismaMock) => Promise<unknown>) =>
      fn(prismaMock),
    );

    const res = await request(app)
      .post(`${BASE}/item-1/movements`)
      .send({ type: 'SALE', quantity: 50, unitCost: 50000, date: '2026-03-01' });

    expect(res.status).toBe(422);
  });

  it('returns 400 when ADJUSTMENT has no notes', async () => {
    prismaMock.inventoryItem.findFirst.mockResolvedValue(mockItem);

    const res = await request(app)
      .post(`${BASE}/item-1/movements`)
      .send({ type: 'ADJUSTMENT', quantity: -5, unitCost: 50000, date: '2026-03-01' });

    expect(res.status).toBe(400);
  });

  it('creates ADJUSTMENT with notes and returns 201', async () => {
    prismaMock.inventoryItem.findFirst.mockResolvedValue(mockItem);
    prismaMock.$transaction.mockImplementation(async (fn: (trx: typeof prismaMock) => Promise<unknown>) =>
      fn(prismaMock),
    );
    prismaMock.inventoryItem.update.mockResolvedValue({});
    prismaMock.inventoryMovement.create.mockResolvedValue({
      ...mockMovement,
      type: 'ADJUSTMENT',
      quantity: -5,
      notes: 'Stock count correction',
    });

    const res = await request(app)
      .post(`${BASE}/item-1/movements`)
      .send({ type: 'ADJUSTMENT', quantity: -5, unitCost: 50000, date: '2026-03-01', notes: 'Stock count correction' });

    expect(res.status).toBe(201);
  });

  it('returns 400 when required fields missing', async () => {
    const res = await request(app)
      .post(`${BASE}/item-1/movements`)
      .send({ type: 'PURCHASE' });

    expect(res.status).toBe(400);
  });

  it('returns 404 when item not found', async () => {
    prismaMock.inventoryItem.findFirst.mockResolvedValue(null);

    const res = await request(app)
      .post(`${BASE}/item-999/movements`)
      .send({ type: 'PURCHASE', quantity: 10, unitCost: 50000, date: '2026-03-01' });

    expect(res.status).toBe(404);
  });
});

// ---------------------------------------------------------------------------
// getLowStockAlerts
// ---------------------------------------------------------------------------
describe('GET /businesses/:businessId/inventory/alerts/low-stock', () => {
  beforeEach(() => vi.clearAllMocks());

  it('returns only items below minimum stock', async () => {
    const lowItem = { ...mockItem, currentStock: 5, minimumStock: 10 };
    const okItem = { ...mockItem, id: 'item-2', currentStock: 50, minimumStock: 10 };
    prismaMock.inventoryItem.findMany.mockResolvedValue([lowItem, okItem]);

    const res = await request(app).get(`${BASE}/alerts/low-stock`);

    expect(res.status).toBe(200);
    expect(res.body.count).toBe(1);
    expect(res.body.data[0].shortfall).toBe(5); // 10 - 5
  });

  it('returns empty when all stock levels are adequate', async () => {
    prismaMock.inventoryItem.findMany.mockResolvedValue([
      { ...mockItem, currentStock: 20, minimumStock: 10 },
    ]);

    const res = await request(app).get(`${BASE}/alerts/low-stock`);

    expect(res.status).toBe(200);
    expect(res.body.count).toBe(0);
  });
});

// ---------------------------------------------------------------------------
// getInventoryValuation
// ---------------------------------------------------------------------------
describe('GET /businesses/:businessId/inventory/valuation', () => {
  beforeEach(() => vi.clearAllMocks());

  it('returns inventory valuation with WAC per item and summary', async () => {
    prismaMock.inventoryItem.findMany.mockResolvedValue([
      { ...mockItem, currentStock: 100, costPrice: 50000, sellingPrice: 80000 },
    ]);

    const res = await request(app).get(`${BASE}/valuation`);

    expect(res.status).toBe(200);
    expect(res.body.data.items).toHaveLength(1);
    expect(res.body.data.items[0].weightedAverageCost).toBe(50000);
    expect(res.body.data.items[0].inventoryValue).toBe(5000000); // 100 × 50,000
    expect(res.body.data.items[0].potentialRevenue).toBe(8000000); // 100 × 80,000
    expect(res.body.data.summary.totalInventoryValue).toBe(5000000);
  });

  it('returns zero summary when no items', async () => {
    prismaMock.inventoryItem.findMany.mockResolvedValue([]);

    const res = await request(app).get(`${BASE}/valuation`);

    expect(res.status).toBe(200);
    expect(res.body.data.summary.totalInventoryValue).toBe(0);
    expect(res.body.data.summary.totalItems).toBe(0);
  });
});

// ---------------------------------------------------------------------------
// getCogsSummary
// ---------------------------------------------------------------------------
describe('GET /businesses/:businessId/inventory/cogs', () => {
  beforeEach(() => vi.clearAllMocks());

  it('returns COGS summary with purchases and sales', async () => {
    const purchaseMovement = {
      ...mockMovement,
      type: 'PURCHASE',
      totalCost: 2500000,
      inventoryItem: { name: 'Widget A', code: 'SKU-001', unit: 'cái' },
    };
    const saleMovement = {
      ...mockMovement,
      id: 'mov-2',
      type: 'SALE',
      totalCost: 3500000,
      quantity: -20,
      inventoryItem: { name: 'Widget A', code: 'SKU-001', unit: 'cái' },
    };
    prismaMock.inventoryMovement.findMany.mockResolvedValue([purchaseMovement, saleMovement]);

    const res = await request(app).get(`${BASE}/cogs`);

    expect(res.status).toBe(200);
    expect(res.body.data.totalPurchaseCost).toBe(2500000);
    expect(res.body.data.totalSalesCost).toBe(3500000);
    expect(res.body.data.grossProfit).toBe(1000000); // 3,500,000 - 2,500,000
    expect(res.body.data.purchaseCount).toBe(1);
    expect(res.body.data.saleCount).toBe(1);
  });

  it('returns zero values when no movements', async () => {
    prismaMock.inventoryMovement.findMany.mockResolvedValue([]);

    const res = await request(app).get(`${BASE}/cogs`);

    expect(res.status).toBe(200);
    expect(res.body.data.totalPurchaseCost).toBe(0);
    expect(res.body.data.totalSalesCost).toBe(0);
    expect(res.body.data.purchaseCount).toBe(0);
    expect(res.body.data.saleCount).toBe(0);
  });

  it('accepts dateFrom and dateTo filter params', async () => {
    prismaMock.inventoryMovement.findMany.mockResolvedValue([]);

    const res = await request(app).get(`${BASE}/cogs?dateFrom=2026-03-01&dateTo=2026-03-31`);

    expect(res.status).toBe(200);
    expect(res.body.data.dateFrom).toBe('2026-03-01');
    expect(res.body.data.dateTo).toBe('2026-03-31');
  });
});
