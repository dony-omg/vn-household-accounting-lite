import { describe, it, expect, vi, beforeEach } from 'vitest';
import request from 'supertest';

// ---------------------------------------------------------------------------
// Mock Prisma before importing app
// ---------------------------------------------------------------------------
const mockPeriod = {
  id: 'period-1',
  businessProfileId: 'biz-1',
  type: 'MONTHLY',
  year: 2026,
  month: 3,
  quarter: null,
  startDate: new Date('2026-03-01T00:00:00.000Z'),
  endDate: new Date('2026-03-31T00:00:00.000Z'),
  status: 'OPEN',
  totalRevenue: 150000000,
  totalExpense: 50000000,
  vatRecord: null,
  pitRecord: null,
  createdAt: new Date(),
  updatedAt: new Date(),
};

const mockBusiness = {
  id: 'biz-1',
  taxCode: '0123456789',
  businessName: 'Tạp Hóa Lan',
  vatMethod: 'DIRECT',
  defaultVatRate: 1,
  businessType: 'trading',
};

const mockVatRecord = {
  id: 'vat-1',
  taxPeriodId: 'period-1',
  businessProfileId: 'biz-1',
  method: 'DIRECT',
  totalRevenue: 150000000,
  taxableRevenue: 150000000,
  vatRate: 1,
  vatAmount: 1500000,
  inputVatAmount: 0,
  payableVatAmount: 1500000,
  dueDate: new Date('2026-04-30T00:00:00.000Z'),
  notes: null,
};

const mockPitRecord = {
  id: 'pit-1',
  taxPeriodId: 'period-1',
  businessProfileId: 'biz-1',
  grossRevenue: 150000000,
  deductibleExpenses: 60000000,
  taxableIncome: 90000000,
  pitRate: 0.5,
  pitAmount: 450000,
  dueDate: new Date('2026-04-30T00:00:00.000Z'),
  notes: null,
};

const prismaMock = {
  taxPeriod: {
    findMany: vi.fn(),
    findFirst: vi.fn(),
    create: vi.fn(),
    update: vi.fn(),
  },
  businessProfile: {
    findUnique: vi.fn(),
  },
  vatRecord: {
    upsert: vi.fn(),
  },
  pitRecord: {
    upsert: vi.fn(),
  },
  $transaction: vi.fn(),
  $queryRaw: vi.fn().mockResolvedValue([{ '?column?': 1 }]),
  $connect: vi.fn().mockResolvedValue(undefined),
  $disconnect: vi.fn().mockResolvedValue(undefined),
};

vi.mock('../config/database', () => ({ default: prismaMock }));

const { default: app } = await import('../app');

const BASE = '/api/businesses/biz-1/tax-periods';

// ---------------------------------------------------------------------------
// listTaxPeriods
// ---------------------------------------------------------------------------
describe('GET /businesses/:businessId/tax-periods', () => {
  beforeEach(() => vi.clearAllMocks());

  it('returns list of tax periods', async () => {
    prismaMock.taxPeriod.findMany.mockResolvedValue([mockPeriod]);

    const res = await request(app).get(BASE);

    expect(res.status).toBe(200);
    expect(res.body.data).toHaveLength(1);
    expect(res.body.data[0].type).toBe('MONTHLY');
  });

  it('filters by year', async () => {
    prismaMock.taxPeriod.findMany.mockResolvedValue([mockPeriod]);

    const res = await request(app).get(`${BASE}?year=2026`);

    expect(res.status).toBe(200);
    expect(prismaMock.taxPeriod.findMany).toHaveBeenCalledWith(
      expect.objectContaining({
        where: expect.objectContaining({ year: 2026 }),
      }),
    );
  });

  it('filters by status', async () => {
    prismaMock.taxPeriod.findMany.mockResolvedValue([mockPeriod]);

    const res = await request(app).get(`${BASE}?status=OPEN`);

    expect(res.status).toBe(200);
    expect(prismaMock.taxPeriod.findMany).toHaveBeenCalledWith(
      expect.objectContaining({
        where: expect.objectContaining({ status: 'OPEN' }),
      }),
    );
  });
});

// ---------------------------------------------------------------------------
// createTaxPeriod
// ---------------------------------------------------------------------------
describe('POST /businesses/:businessId/tax-periods', () => {
  beforeEach(() => vi.clearAllMocks());

  it('creates a MONTHLY period and returns 201', async () => {
    prismaMock.taxPeriod.create.mockResolvedValue(mockPeriod);

    const res = await request(app).post(BASE).send({
      type: 'MONTHLY',
      year: 2026,
      month: 3,
      startDate: '2026-03-01',
      endDate: '2026-03-31',
    });

    expect(res.status).toBe(201);
    expect(res.body.data.type).toBe('MONTHLY');
  });

  it('creates a QUARTERLY period and returns 201', async () => {
    const quarterlyPeriod = { ...mockPeriod, type: 'QUARTERLY', quarter: 1, month: null };
    prismaMock.taxPeriod.create.mockResolvedValue(quarterlyPeriod);

    const res = await request(app).post(BASE).send({
      type: 'QUARTERLY',
      year: 2026,
      quarter: 1,
      startDate: '2026-01-01',
      endDate: '2026-03-31',
    });

    expect(res.status).toBe(201);
  });

  it('creates an ANNUAL period and returns 201', async () => {
    const annualPeriod = { ...mockPeriod, type: 'ANNUAL', month: null };
    prismaMock.taxPeriod.create.mockResolvedValue(annualPeriod);

    const res = await request(app).post(BASE).send({
      type: 'ANNUAL',
      year: 2026,
      startDate: '2026-01-01',
      endDate: '2026-12-31',
    });

    expect(res.status).toBe(201);
  });

  it('returns 400 when required fields are missing', async () => {
    const res = await request(app).post(BASE).send({ type: 'MONTHLY', year: 2026 });

    expect(res.status).toBe(400);
  });

  it('returns 400 when QUARTERLY period missing quarter', async () => {
    const res = await request(app).post(BASE).send({
      type: 'QUARTERLY',
      year: 2026,
      startDate: '2026-01-01',
      endDate: '2026-03-31',
    });

    expect(res.status).toBe(400);
  });

  it('returns 400 when MONTHLY period missing month', async () => {
    const res = await request(app).post(BASE).send({
      type: 'MONTHLY',
      year: 2026,
      startDate: '2026-03-01',
      endDate: '2026-03-31',
    });

    expect(res.status).toBe(400);
  });
});

// ---------------------------------------------------------------------------
// getTaxPeriod
// ---------------------------------------------------------------------------
describe('GET /businesses/:businessId/tax-periods/:periodId', () => {
  beforeEach(() => vi.clearAllMocks());

  it('returns 200 with period data', async () => {
    prismaMock.taxPeriod.findFirst.mockResolvedValue(mockPeriod);

    const res = await request(app).get(`${BASE}/period-1`);

    expect(res.status).toBe(200);
    expect(res.body.data.id).toBe('period-1');
  });

  it('returns 404 when period not found', async () => {
    prismaMock.taxPeriod.findFirst.mockResolvedValue(null);

    const res = await request(app).get(`${BASE}/nonexistent`);

    expect(res.status).toBe(404);
  });
});

// ---------------------------------------------------------------------------
// updateTaxPeriod
// ---------------------------------------------------------------------------
describe('PATCH /businesses/:businessId/tax-periods/:periodId', () => {
  beforeEach(() => vi.clearAllMocks());

  it('updates status to FILED and returns 200', async () => {
    prismaMock.taxPeriod.findFirst.mockResolvedValue(mockPeriod);
    prismaMock.taxPeriod.update.mockResolvedValue({ ...mockPeriod, status: 'FILED' });

    const res = await request(app).patch(`${BASE}/period-1`).send({ status: 'FILED' });

    expect(res.status).toBe(200);
    expect(res.body.data.status).toBe('FILED');
  });

  it('returns 404 when period not found', async () => {
    prismaMock.taxPeriod.findFirst.mockResolvedValue(null);

    const res = await request(app).patch(`${BASE}/nonexistent`).send({ status: 'FILED' });

    expect(res.status).toBe(404);
  });
});

// ---------------------------------------------------------------------------
// calculateTaxDeclaration
// ---------------------------------------------------------------------------
describe('POST /businesses/:businessId/tax-periods/:periodId/calculate', () => {
  beforeEach(() => vi.clearAllMocks());

  it('calculates VAT and PIT for DIRECT method and returns 200', async () => {
    prismaMock.taxPeriod.findFirst.mockResolvedValue(mockPeriod);
    prismaMock.businessProfile.findUnique.mockResolvedValue(mockBusiness);
    prismaMock.$transaction.mockImplementation(
      async (fn: (trx: typeof prismaMock) => Promise<unknown>) => fn(prismaMock),
    );
    prismaMock.vatRecord.upsert.mockResolvedValue(mockVatRecord);
    prismaMock.pitRecord.upsert.mockResolvedValue(mockPitRecord);
    prismaMock.taxPeriod.update.mockResolvedValue({
      ...mockPeriod,
      vatRecord: mockVatRecord,
      pitRecord: mockPitRecord,
    });

    const res = await request(app).post(`${BASE}/period-1/calculate`).send({
      vatRate: 1,
      pitRate: 0.5,
    });

    expect(res.status).toBe(200);
    expect(res.body.data).toBeDefined();
  });

  it('returns 404 when period not found', async () => {
    prismaMock.taxPeriod.findFirst.mockResolvedValue(null);
    prismaMock.businessProfile.findUnique.mockResolvedValue(mockBusiness);

    const res = await request(app).post(`${BASE}/nonexistent/calculate`).send({});

    expect(res.status).toBe(404);
  });

  it('returns 404 when business not found', async () => {
    prismaMock.taxPeriod.findFirst.mockResolvedValue(mockPeriod);
    prismaMock.businessProfile.findUnique.mockResolvedValue(null);

    const res = await request(app).post(`${BASE}/period-1/calculate`).send({});

    expect(res.status).toBe(404);
  });
});

// ---------------------------------------------------------------------------
// getTaxSummary
// ---------------------------------------------------------------------------
describe('GET /businesses/:businessId/tax-periods/:periodId/summary', () => {
  beforeEach(() => vi.clearAllMocks());

  it('returns 200 with full tax summary', async () => {
    const periodWithData = {
      ...mockPeriod,
      totalExpense: 50000000,
      netIncome: 100000000,
      vatRecord: mockVatRecord,
      pitRecord: mockPitRecord,
      transactions: [
        { type: 'REVENUE', totalAmount: 150000000, vatAmount: 1500000 },
        { type: 'EXPENSE', totalAmount: 50000000, vatAmount: 0 },
      ],
    };
    prismaMock.taxPeriod.findFirst.mockResolvedValue(periodWithData);

    const res = await request(app).get(`${BASE}/period-1/summary`);

    expect(res.status).toBe(200);
    expect(res.body.data.financials.totalRevenue).toBe(150000000);
    expect(res.body.data.financials.revenueCount).toBe(1);
    expect(res.body.data.financials.expenseCount).toBe(1);
    expect(res.body.data.totalTaxPayable).toBe(
      mockVatRecord.payableVatAmount + mockPitRecord.pitAmount,
    );
  });

  it('returns totalTaxPayable as null when no tax records', async () => {
    const periodNoTax = {
      ...mockPeriod,
      totalExpense: 0,
      netIncome: 150000000,
      vatRecord: null,
      pitRecord: null,
      transactions: [],
    };
    prismaMock.taxPeriod.findFirst.mockResolvedValue(periodNoTax);

    const res = await request(app).get(`${BASE}/period-1/summary`);

    expect(res.status).toBe(200);
    expect(res.body.data.totalTaxPayable).toBeNull();
  });

  it('returns 404 when period not found', async () => {
    prismaMock.taxPeriod.findFirst.mockResolvedValue(null);

    const res = await request(app).get(`${BASE}/nonexistent/summary`);

    expect(res.status).toBe(404);
  });
});
