import { describe, it, expect, vi, beforeEach } from 'vitest';
import request from 'supertest';

// ---------------------------------------------------------------------------
// Mock Prisma before importing app
// ---------------------------------------------------------------------------
const mockTransaction = {
  id: 'tx-1',
  businessProfileId: 'biz-1',
  type: 'REVENUE',
  categoryId: 'cat-1',
  debitAccountId: 'acc-1',
  creditAccountId: 'acc-2',
  amount: 1000000,
  vatRate: 0,
  vatAmount: 0,
  totalAmount: 1000000,
  date: new Date('2026-03-01T00:00:00.000Z'),
  description: 'Sale of goods',
  reference: 'INV-001',
  paymentMethod: 'CASH',
  taxPeriodId: 'period-1',
  createdAt: new Date(),
  updatedAt: new Date(),
  category: { id: 'cat-1', name: 'Sales' },
  debitAccount: { id: 'acc-1', code: '131', name: 'Receivable' },
  creditAccount: { id: 'acc-2', code: '511', name: 'Revenue' },
  taxPeriod: { id: 'period-1', status: 'OPEN' },
};

const prismaMock = {
  transaction: {
    findMany: vi.fn(),
    findFirst: vi.fn(),
    create: vi.fn(),
    update: vi.fn(),
    delete: vi.fn(),
    count: vi.fn(),
    aggregate: vi.fn(),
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

const BASE = '/api/businesses/biz-1/transactions';

// ---------------------------------------------------------------------------
// listTransactions
// ---------------------------------------------------------------------------
describe('GET /businesses/:businessId/transactions', () => {
  beforeEach(() => vi.clearAllMocks());

  it('returns paginated transaction list', async () => {
    prismaMock.transaction.findMany.mockResolvedValue([mockTransaction]);
    prismaMock.transaction.count.mockResolvedValue(1);

    const res = await request(app).get(BASE);

    expect(res.status).toBe(200);
    expect(res.body.data).toHaveLength(1);
    expect(res.body.meta.total).toBe(1);
  });

  it('filters by type', async () => {
    prismaMock.transaction.findMany.mockResolvedValue([mockTransaction]);
    prismaMock.transaction.count.mockResolvedValue(1);

    const res = await request(app).get(`${BASE}?type=REVENUE`);

    expect(res.status).toBe(200);
    expect(prismaMock.transaction.findMany).toHaveBeenCalledWith(
      expect.objectContaining({ where: expect.objectContaining({ type: 'REVENUE' }) }),
    );
  });
});

// ---------------------------------------------------------------------------
// getTransaction
// ---------------------------------------------------------------------------
describe('GET /businesses/:businessId/transactions/:transactionId', () => {
  beforeEach(() => vi.clearAllMocks());

  it('returns 200 with transaction data', async () => {
    prismaMock.transaction.findFirst.mockResolvedValue(mockTransaction);

    const res = await request(app).get(`${BASE}/tx-1`);

    expect(res.status).toBe(200);
    expect(res.body.data.id).toBe('tx-1');
  });

  it('returns 404 when transaction not found', async () => {
    prismaMock.transaction.findFirst.mockResolvedValue(null);

    const res = await request(app).get(`${BASE}/tx-999`);

    expect(res.status).toBe(404);
  });
});

// ---------------------------------------------------------------------------
// createTransaction
// ---------------------------------------------------------------------------
describe('POST /businesses/:businessId/transactions', () => {
  beforeEach(() => vi.clearAllMocks());

  const validBody = {
    type: 'REVENUE',
    categoryId: 'cat-1',
    debitAccountId: 'acc-1',
    creditAccountId: 'acc-2',
    amount: 1000000,
    date: '2026-03-01',
    description: 'Sale of goods',
    paymentMethod: 'CASH',
  };

  it('creates a transaction and returns 201', async () => {
    prismaMock.transaction.findFirst.mockResolvedValue(null); // no duplicate
    prismaMock.$transaction.mockImplementation(async (fn: (trx: typeof prismaMock) => Promise<unknown>) =>
      fn(prismaMock),
    );
    prismaMock.transaction.create.mockResolvedValue(mockTransaction);
    prismaMock.account.update.mockResolvedValue({});
    prismaMock.taxPeriod.update.mockResolvedValue({});

    const res = await request(app).post(BASE).send(validBody);

    expect(res.status).toBe(201);
    expect(res.body.data.id).toBe('tx-1');
  });

  it('returns 400 when required fields are missing', async () => {
    const res = await request(app).post(BASE).send({ type: 'REVENUE' });

    expect(res.status).toBe(400);
  });

  it('returns 400 when amount is 0 or negative', async () => {
    const res = await request(app).post(BASE).send({ ...validBody, amount: 0 });
    expect(res.status).toBe(400);

    const res2 = await request(app).post(BASE).send({ ...validBody, amount: -500 });
    expect(res2.status).toBe(400);
  });

  it('returns 409 when a duplicate reference exists', async () => {
    prismaMock.transaction.findFirst.mockResolvedValue(mockTransaction); // duplicate found

    const res = await request(app).post(BASE).send({ ...validBody, reference: 'INV-001' });

    expect(res.status).toBe(409);
  });

  it('calculates VAT amount and totalAmount correctly', async () => {
    prismaMock.transaction.findFirst.mockResolvedValue(null);
    prismaMock.$transaction.mockImplementation(async (fn: (trx: typeof prismaMock) => Promise<unknown>) =>
      fn(prismaMock),
    );
    const capturedCreate = { ...mockTransaction, totalAmount: 1100000, vatAmount: 100000 };
    prismaMock.transaction.create.mockResolvedValue(capturedCreate);
    prismaMock.account.update.mockResolvedValue({});

    await request(app)
      .post(BASE)
      .send({ ...validBody, vatRate: 0.1 });

    expect(prismaMock.transaction.create).toHaveBeenCalledWith(
      expect.objectContaining({
        data: expect.objectContaining({
          vatAmount: 100000,
          totalAmount: 1100000,
        }),
      }),
    );
  });
});

// ---------------------------------------------------------------------------
// updateTransaction
// ---------------------------------------------------------------------------
describe('PATCH /businesses/:businessId/transactions/:transactionId', () => {
  beforeEach(() => vi.clearAllMocks());

  it('updates description and returns 200', async () => {
    prismaMock.transaction.findFirst.mockResolvedValue(mockTransaction);
    prismaMock.transaction.update.mockResolvedValue({ ...mockTransaction, description: 'Updated' });

    const res = await request(app).patch(`${BASE}/tx-1`).send({ description: 'Updated' });

    expect(res.status).toBe(200);
    expect(res.body.data.description).toBe('Updated');
  });

  it('returns 404 when transaction not found', async () => {
    prismaMock.transaction.findFirst.mockResolvedValue(null);

    const res = await request(app).patch(`${BASE}/tx-999`).send({ description: 'X' });

    expect(res.status).toBe(404);
  });

  it('returns 422 when tax period is FILED', async () => {
    prismaMock.transaction.findFirst.mockResolvedValue({
      ...mockTransaction,
      taxPeriod: { id: 'period-1', status: 'FILED' },
    });

    const res = await request(app).patch(`${BASE}/tx-1`).send({ description: 'X' });

    expect(res.status).toBe(422);
  });

  it('returns 422 when tax period is CLOSED', async () => {
    prismaMock.transaction.findFirst.mockResolvedValue({
      ...mockTransaction,
      taxPeriod: { id: 'period-1', status: 'CLOSED' },
    });

    const res = await request(app).patch(`${BASE}/tx-1`).send({ description: 'X' });

    expect(res.status).toBe(422);
  });
});

// ---------------------------------------------------------------------------
// deleteTransaction
// ---------------------------------------------------------------------------
describe('DELETE /businesses/:businessId/transactions/:transactionId', () => {
  beforeEach(() => vi.clearAllMocks());

  it('deletes a transaction and returns 204', async () => {
    prismaMock.transaction.findFirst.mockResolvedValue(mockTransaction);
    prismaMock.$transaction.mockImplementation(async (fn: (trx: typeof prismaMock) => Promise<unknown>) =>
      fn(prismaMock),
    );
    prismaMock.transaction.delete.mockResolvedValue({});
    prismaMock.account.update.mockResolvedValue({});
    prismaMock.taxPeriod.update.mockResolvedValue({});

    const res = await request(app).delete(`${BASE}/tx-1`);

    expect(res.status).toBe(204);
  });

  it('returns 404 when transaction not found', async () => {
    prismaMock.transaction.findFirst.mockResolvedValue(null);

    const res = await request(app).delete(`${BASE}/tx-999`);

    expect(res.status).toBe(404);
  });

  it('returns 422 when tax period is CLOSED', async () => {
    prismaMock.transaction.findFirst.mockResolvedValue({
      ...mockTransaction,
      taxPeriod: { id: 'period-1', status: 'CLOSED' },
    });

    const res = await request(app).delete(`${BASE}/tx-1`);

    expect(res.status).toBe(422);
  });
});

// ---------------------------------------------------------------------------
// getBalance
// ---------------------------------------------------------------------------
describe('GET /businesses/:businessId/transactions/balance', () => {
  beforeEach(() => vi.clearAllMocks());

  it('returns aggregated revenue, expense, and net balance', async () => {
    prismaMock.transaction.aggregate
      .mockResolvedValueOnce({ _sum: { totalAmount: 5000000 }, _count: 3 })   // revenue
      .mockResolvedValueOnce({ _sum: { totalAmount: 2000000 }, _count: 2 }); // expense

    const res = await request(app).get(`${BASE}/balance`);

    expect(res.status).toBe(200);
    expect(res.body.data.totalRevenue).toBe(5000000);
    expect(res.body.data.totalExpense).toBe(2000000);
    expect(res.body.data.netBalance).toBe(3000000);
  });
});

// ---------------------------------------------------------------------------
// getDailySummary
// ---------------------------------------------------------------------------
describe('GET /businesses/:businessId/transactions/daily-summary', () => {
  beforeEach(() => vi.clearAllMocks());

  it('returns transactions grouped by day with running balance', async () => {
    const txDay1 = { ...mockTransaction, date: new Date('2026-03-01T00:00:00Z'), totalAmount: 1000000, type: 'REVENUE' };
    const txDay2Expense = { ...mockTransaction, id: 'tx-2', date: new Date('2026-03-02T00:00:00Z'), totalAmount: 400000, type: 'EXPENSE' };
    const txDay2Revenue = { ...mockTransaction, id: 'tx-3', date: new Date('2026-03-02T00:00:00Z'), totalAmount: 600000, type: 'REVENUE' };

    prismaMock.transaction.findMany.mockResolvedValue([txDay1, txDay2Expense, txDay2Revenue]);

    const res = await request(app).get(`${BASE}/daily-summary`);

    expect(res.status).toBe(200);
    const days = res.body.data;
    expect(days).toHaveLength(2);

    const day1 = days.find((d: { date: string }) => d.date === '2026-03-01');
    expect(day1.totalRevenue).toBe(1000000);
    expect(day1.totalExpense).toBe(0);
    expect(day1.netBalance).toBe(1000000);
    expect(day1.runningBalance).toBe(1000000);

    const day2 = days.find((d: { date: string }) => d.date === '2026-03-02');
    expect(day2.totalRevenue).toBe(600000);
    expect(day2.totalExpense).toBe(400000);
    expect(day2.netBalance).toBe(200000);
    expect(day2.runningBalance).toBe(1200000); // 1000000 + 200000
  });

  it('returns empty array when no transactions', async () => {
    prismaMock.transaction.findMany.mockResolvedValue([]);

    const res = await request(app).get(`${BASE}/daily-summary`);

    expect(res.status).toBe(200);
    expect(res.body.data).toHaveLength(0);
  });
});
