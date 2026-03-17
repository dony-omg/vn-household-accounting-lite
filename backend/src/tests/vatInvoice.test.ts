import { describe, it, expect, vi, beforeEach } from 'vitest';
import request from 'supertest';
import { getNextTaxDeadlines } from '../services/taxCalendar';

// ---------------------------------------------------------------------------
// Mock Prisma before importing app
// ---------------------------------------------------------------------------
const mockInvoice = {
  id: 'inv-1',
  businessProfileId: 'biz-1',
  taxPeriodId: null,
  type: 'INCOMING',
  invoiceNumber: 'HD-0001',
  sellerMst: '0123456789',
  buyerMst: null,
  sellerName: 'Supplier Co.',
  buyerName: null,
  date: new Date('2026-03-01T00:00:00.000Z'),
  amount: 1000000,
  vatRate: 10,
  vatAmount: 100000,
  totalAmount: 1100000,
  description: 'Office supplies',
  notes: null,
  createdAt: new Date(),
  updatedAt: new Date(),
};

const prismaMock = {
  vatInvoice: {
    findMany: vi.fn(),
    findFirst: vi.fn(),
    create: vi.fn(),
    update: vi.fn(),
    delete: vi.fn(),
  },
  $queryRaw: vi.fn().mockResolvedValue([{ '?column?': 1 }]),
  $connect: vi.fn().mockResolvedValue(undefined),
  $disconnect: vi.fn().mockResolvedValue(undefined),
};

vi.mock('../config/database', () => ({ default: prismaMock }));

const { default: app } = await import('../app');

const BASE = '/api/businesses/biz-1/vat-invoices';

// ---------------------------------------------------------------------------
// listVatInvoices
// ---------------------------------------------------------------------------
describe('GET /businesses/:businessId/vat-invoices', () => {
  beforeEach(() => vi.clearAllMocks());

  it('returns invoices with VAT summary', async () => {
    const outgoing = { ...mockInvoice, id: 'inv-2', type: 'OUTGOING', vatAmount: 200000 };
    prismaMock.vatInvoice.findMany.mockResolvedValue([mockInvoice, outgoing]);

    const res = await request(app).get(BASE);

    expect(res.status).toBe(200);
    expect(res.body.data).toHaveLength(2);
    expect(res.body.summary.totalInputVat).toBe(100000);
    expect(res.body.summary.totalOutputVat).toBe(200000);
    expect(res.body.summary.netVatPayable).toBe(100000); // 200000 - 100000
  });

  it('filters by type', async () => {
    prismaMock.vatInvoice.findMany.mockResolvedValue([mockInvoice]);

    const res = await request(app).get(`${BASE}?type=INCOMING`);

    expect(res.status).toBe(200);
    expect(prismaMock.vatInvoice.findMany).toHaveBeenCalledWith(
      expect.objectContaining({ where: expect.objectContaining({ type: 'INCOMING' }) }),
    );
  });
});

// ---------------------------------------------------------------------------
// getVatInvoice
// ---------------------------------------------------------------------------
describe('GET /businesses/:businessId/vat-invoices/:invoiceId', () => {
  beforeEach(() => vi.clearAllMocks());

  it('returns invoice data', async () => {
    prismaMock.vatInvoice.findFirst.mockResolvedValue(mockInvoice);

    const res = await request(app).get(`${BASE}/inv-1`);

    expect(res.status).toBe(200);
    expect(res.body.data.invoiceNumber).toBe('HD-0001');
  });

  it('returns 404 when not found', async () => {
    prismaMock.vatInvoice.findFirst.mockResolvedValue(null);

    const res = await request(app).get(`${BASE}/inv-999`);

    expect(res.status).toBe(404);
  });
});

// ---------------------------------------------------------------------------
// createVatInvoice
// ---------------------------------------------------------------------------
describe('POST /businesses/:businessId/vat-invoices', () => {
  beforeEach(() => vi.clearAllMocks());

  const validBody = {
    type: 'INCOMING',
    invoiceNumber: 'HD-0001',
    sellerMst: '0123456789',
    date: '2026-03-01',
    amount: 1000000,
    vatRate: 10,
  };

  it('creates an invoice with auto-calculated VAT and returns 201', async () => {
    prismaMock.vatInvoice.create.mockResolvedValue(mockInvoice);

    const res = await request(app).post(BASE).send(validBody);

    expect(res.status).toBe(201);
    expect(prismaMock.vatInvoice.create).toHaveBeenCalledWith(
      expect.objectContaining({
        data: expect.objectContaining({
          vatAmount: 100000,   // 1,000,000 × 10%
          totalAmount: 1100000, // 1,000,000 + 100,000
        }),
      }),
    );
  });

  it('accepts vatRate of 0%', async () => {
    prismaMock.vatInvoice.create.mockResolvedValue({ ...mockInvoice, vatRate: 0, vatAmount: 0, totalAmount: 1000000 });

    const res = await request(app).post(BASE).send({ ...validBody, vatRate: 0 });

    expect(res.status).toBe(201);
  });

  it('accepts vatRate of 5%', async () => {
    prismaMock.vatInvoice.create.mockResolvedValue({ ...mockInvoice, vatRate: 5, vatAmount: 50000, totalAmount: 1050000 });

    const res = await request(app).post(BASE).send({ ...validBody, vatRate: 5 });

    expect(res.status).toBe(201);
  });

  it('rejects invalid VAT rate (e.g. 7%)', async () => {
    const res = await request(app).post(BASE).send({ ...validBody, vatRate: 7 });

    expect(res.status).toBe(400);
    expect(res.body.message).toMatch(/Invalid VAT rate/);
  });

  it('returns 400 when amount is zero or negative', async () => {
    const res = await request(app).post(BASE).send({ ...validBody, amount: 0 });
    expect(res.status).toBe(400);
  });

  it('returns 400 when required fields missing', async () => {
    const res = await request(app).post(BASE).send({ type: 'INCOMING' });
    expect(res.status).toBe(400);
  });
});

// ---------------------------------------------------------------------------
// updateVatInvoice
// ---------------------------------------------------------------------------
describe('PATCH /businesses/:businessId/vat-invoices/:invoiceId', () => {
  beforeEach(() => vi.clearAllMocks());

  it('updates invoice and recalculates VAT amounts', async () => {
    prismaMock.vatInvoice.findFirst.mockResolvedValue(mockInvoice);
    prismaMock.vatInvoice.update.mockResolvedValue({ ...mockInvoice, amount: 2000000, vatAmount: 200000, totalAmount: 2200000 });

    const res = await request(app).patch(`${BASE}/inv-1`).send({ amount: 2000000 });

    expect(res.status).toBe(200);
    expect(prismaMock.vatInvoice.update).toHaveBeenCalledWith(
      expect.objectContaining({
        data: expect.objectContaining({
          vatAmount: 200000,   // 2,000,000 × 10%
          totalAmount: 2200000,
        }),
      }),
    );
  });

  it('rejects invalid VAT rate update', async () => {
    prismaMock.vatInvoice.findFirst.mockResolvedValue(mockInvoice);

    const res = await request(app).patch(`${BASE}/inv-1`).send({ vatRate: 3 });

    expect(res.status).toBe(400);
  });

  it('returns 404 when not found', async () => {
    prismaMock.vatInvoice.findFirst.mockResolvedValue(null);

    const res = await request(app).patch(`${BASE}/inv-999`).send({ notes: 'test' });

    expect(res.status).toBe(404);
  });
});

// ---------------------------------------------------------------------------
// deleteVatInvoice
// ---------------------------------------------------------------------------
describe('DELETE /businesses/:businessId/vat-invoices/:invoiceId', () => {
  beforeEach(() => vi.clearAllMocks());

  it('deletes invoice and returns 204', async () => {
    prismaMock.vatInvoice.findFirst.mockResolvedValue(mockInvoice);
    prismaMock.vatInvoice.delete.mockResolvedValue({});

    const res = await request(app).delete(`${BASE}/inv-1`);

    expect(res.status).toBe(204);
  });

  it('returns 404 when not found', async () => {
    prismaMock.vatInvoice.findFirst.mockResolvedValue(null);

    const res = await request(app).delete(`${BASE}/inv-999`);

    expect(res.status).toBe(404);
  });
});

// ---------------------------------------------------------------------------
// getTaxCalendar
// ---------------------------------------------------------------------------
describe('GET /businesses/:businessId/vat-invoices/tax-calendar', () => {
  beforeEach(() => vi.clearAllMocks());

  it('returns 3 upcoming quarterly tax deadlines by default', async () => {
    const res = await request(app).get(`${BASE}/tax-calendar`);

    expect(res.status).toBe(200);
    expect(res.body.data).toHaveLength(3);
    // Each deadline should have required fields
    const d = res.body.data[0];
    expect(d).toHaveProperty('quarter');
    expect(d).toHaveProperty('year');
    expect(d).toHaveProperty('dueDate');
    expect(d).toHaveProperty('daysUntilDue');
    expect(d).toHaveProperty('periodStart');
    expect(d).toHaveProperty('periodEnd');
  });

  it('respects count query param', async () => {
    const res = await request(app).get(`${BASE}/tax-calendar?count=5`);

    expect(res.status).toBe(200);
    expect(res.body.data).toHaveLength(5);
  });
});

// ---------------------------------------------------------------------------
// getNextTaxDeadlines unit tests
// ---------------------------------------------------------------------------
describe('getNextTaxDeadlines()', () => {
  it('returns deadlines in chronological order', () => {
    const ref = new Date('2026-01-15');
    const deadlines = getNextTaxDeadlines(3, ref);

    expect(deadlines).toHaveLength(3);
    // Q1 2026 → due April 30, 2026
    expect(deadlines[0].dueDate).toBe('2026-04-30');
    expect(deadlines[0].quarter).toBe(1);
    expect(deadlines[0].year).toBe(2026);
    // Q2 2026 → due July 30, 2026
    expect(deadlines[1].dueDate).toBe('2026-07-30');
    // Q3 2026 → due October 30, 2026
    expect(deadlines[2].dueDate).toBe('2026-10-30');
  });

  it('skips past deadlines', () => {
    // Reference date: June 1, 2026 — Q1 deadline (Apr 30) is past
    const ref = new Date('2026-06-01');
    const deadlines = getNextTaxDeadlines(3, ref);

    // First upcoming is Q2 due July 30
    expect(deadlines[0].dueDate).toBe('2026-07-30');
    expect(deadlines[0].quarter).toBe(2);
  });

  it('wraps to next year for Q4 deadline', () => {
    const ref = new Date('2026-11-01');
    const deadlines = getNextTaxDeadlines(3, ref);

    // Q4 2026 → due Jan 30, 2027
    expect(deadlines[0].dueDate).toBe('2027-01-30');
    expect(deadlines[0].quarter).toBe(4);
    expect(deadlines[0].year).toBe(2026);
  });
});

// ---------------------------------------------------------------------------
// VAT rate validation in transaction creation
// ---------------------------------------------------------------------------
describe('VAT rate validation in POST /businesses/:businessId/transactions', () => {
  beforeEach(() => vi.clearAllMocks());

  const txBase = '/api/businesses/biz-1/transactions';

  const validTx = {
    type: 'REVENUE',
    categoryId: 'cat-1',
    debitAccountId: 'acc-1',
    creditAccountId: 'acc-2',
    amount: 1000000,
    date: '2026-03-01',
    description: 'Sales revenue',
  };

  it('rejects vatRate of 0.07 (7%)', async () => {
    const res = await request(app).post(txBase).send({ ...validTx, vatRate: 0.07 });
    expect(res.status).toBe(400);
    expect(res.body.message).toMatch(/Invalid VAT rate/);
  });

  it('does not reject vatRate of 0 at validation step', async () => {
    // vatRate 0 is valid; test will still fail for other reasons (missing prisma mocks)
    // but the failure should not be about VAT rate validation
    const res = await request(app).post(txBase).send({ ...validTx, vatRate: 0 });
    if (res.status === 400) {
      expect(res.body.message).not.toMatch(/Invalid VAT rate/);
    }
  });
});
