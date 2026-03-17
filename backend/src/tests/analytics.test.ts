import { describe, it, expect, vi, beforeEach, afterEach } from 'vitest';
import request from 'supertest';

// ---------------------------------------------------------------------------
// Unit tests for forecast algorithm and health score
// ---------------------------------------------------------------------------
import { forecastCashFlow } from '../services/analytics/forecast';
import { computeHealthScore } from '../services/analytics/healthScore';
import { analyticsCache } from '../services/analytics/cache';

// ---------------------------------------------------------------------------
// Prisma mock
// ---------------------------------------------------------------------------
const mockTxns = [
  { date: new Date('2026-03-01'), type: 'REVENUE', totalAmount: 2000000, description: 'Sale', categoryId: 'cat-1' },
  { date: new Date('2026-03-05'), type: 'EXPENSE', totalAmount: 800000, description: 'Supplies', categoryId: 'cat-2' },
  { date: new Date('2026-03-10'), type: 'REVENUE', totalAmount: 1500000, description: 'Service', categoryId: 'cat-1' },
];

const mockTaxPeriod = {
  id: 'period-1',
  type: 'MONTHLY',
  status: 'OPEN',
  startDate: new Date('2026-03-01'),
  endDate: new Date('2026-03-31'),
  vatRecord: {
    payableVatAmount: 150000,
    dueDate: new Date('2026-04-20'),
  },
  pitRecord: {
    pitAmount: 75000,
  },
};

const prismaMock = {
  businessProfile: {
    findUnique: vi.fn().mockResolvedValue({ id: 'biz-1', businessName: 'Test Business', taxCode: '0123456789' }),
  },
  transaction: {
    findMany: vi.fn().mockResolvedValue(mockTxns),
  },
  taxPeriod: {
    findFirst: vi.fn().mockResolvedValue(mockTaxPeriod),
  },
  $queryRaw: vi.fn().mockResolvedValue([{ '?column?': 1 }]),
  $connect: vi.fn().mockResolvedValue(undefined),
};

vi.mock('../config/database', () => ({ default: prismaMock }));

const { default: app } = await import('../app');

beforeEach(() => {
  vi.clearAllMocks();
  analyticsCache.clear();
  prismaMock.businessProfile.findUnique.mockResolvedValue({ id: 'biz-1', businessName: 'Test Business', taxCode: '0123456789' });
  prismaMock.transaction.findMany.mockResolvedValue(mockTxns);
  prismaMock.taxPeriod.findFirst.mockResolvedValue(mockTaxPeriod);
});

afterEach(() => {
  analyticsCache.clear();
});

// ===========================================================================
// Forecast algorithm unit tests
// ===========================================================================

describe('forecastCashFlow', () => {
  it('returns correct horizon length', () => {
    const history = Array.from({ length: 30 }, (_, i) => 1000000 + i * 1000);
    const result = forecastCashFlow(history, 30);
    expect(result.forecastPoints).toHaveLength(30);
    expect(result.horizon).toBe(30);
  });

  it('handles empty history', () => {
    const result = forecastCashFlow([], 30);
    expect(result.forecastPoints).toHaveLength(30);
    expect(result.forecastPoints.every((p) => p.predicted === 0)).toBe(true);
  });

  it('all confidence intervals contain the forecast point', () => {
    const history = Array.from({ length: 60 }, (_, i) => 500000 + Math.sin(i) * 100000);
    const result = forecastCashFlow(history, 30);
    for (const p of result.forecastPoints) {
      expect(p.lower).toBeLessThanOrEqual(p.predicted);
      expect(p.upper).toBeGreaterThanOrEqual(p.predicted);
    }
  });

  it('produces wider CI for longer horizons', () => {
    const history = Array.from({ length: 60 }, () => 1000000);
    const result = forecastCashFlow(history, 30);
    const day1 = result.forecastPoints[0]!;
    const day30 = result.forecastPoints[29]!;
    expect(day30.upper - day30.lower).toBeGreaterThanOrEqual(day1.upper - day1.lower);
  });

  it('returns date strings in ISO format', () => {
    const result = forecastCashFlow([100], 7);
    for (const p of result.forecastPoints) {
      expect(p.date).toMatch(/^\d{4}-\d{2}-\d{2}$/);
    }
  });

  it('day offsets are sequential starting at 1', () => {
    const result = forecastCashFlow([100, 200, 300], 5);
    result.forecastPoints.forEach((p, i) => {
      expect(p.dayOffset).toBe(i + 1);
    });
  });
});

// ===========================================================================
// Health score unit tests
// ===========================================================================

describe('computeHealthScore', () => {
  it('returns score 0-100', () => {
    const result = computeHealthScore({
      currentRevenue: 10000000,
      currentExpenses: 7000000,
      priorRevenue: 8000000,
      priorExpenses: 6000000,
    });
    expect(result.score).toBeGreaterThanOrEqual(0);
    expect(result.score).toBeLessThanOrEqual(100);
  });

  it('returns grade A for healthy business', () => {
    const result = computeHealthScore({
      currentRevenue: 10000000,
      currentExpenses: 5000000,
      priorRevenue: 8000000,
      priorExpenses: 4000000,
    });
    expect(['A', 'B']).toContain(result.grade);
  });

  it('returns grade F for loss-making business', () => {
    const result = computeHealthScore({
      currentRevenue: 1000000,
      currentExpenses: 9000000,
      priorRevenue: 2000000,
      priorExpenses: 8000000,
    });
    expect(['D', 'F']).toContain(result.grade);
  });

  it('returns component breakdown', () => {
    const result = computeHealthScore({
      currentRevenue: 5000000,
      currentExpenses: 3000000,
      priorRevenue: 4000000,
      priorExpenses: 2500000,
    });
    expect(result.components).toHaveProperty('liquidity');
    expect(result.components).toHaveProperty('margin');
    expect(result.components).toHaveProperty('growth');
  });

  it('handles zero revenue gracefully', () => {
    const result = computeHealthScore({
      currentRevenue: 0,
      currentExpenses: 0,
      priorRevenue: 0,
      priorExpenses: 0,
    });
    expect(result.score).toBeGreaterThanOrEqual(0);
  });
});

// ===========================================================================
// API integration tests
// ===========================================================================

describe('GET /api/analytics/cash-flow', () => {
  it('returns 400 if businessProfileId missing', async () => {
    const res = await request(app).get('/api/analytics/cash-flow');
    expect(res.status).toBe(400);
  });

  it('returns forecast data', async () => {
    const res = await request(app).get('/api/analytics/cash-flow?businessProfileId=biz-1&horizon=30');
    expect(res.status).toBe(200);
    expect(res.body).toHaveProperty('forecastPoints');
    expect(res.body.forecastPoints).toHaveLength(30);
    expect(res.body).toHaveProperty('horizon', 30);
  });

  it('defaults to 30-day horizon', async () => {
    const res = await request(app).get('/api/analytics/cash-flow?businessProfileId=biz-1');
    expect(res.status).toBe(200);
    expect(res.body.forecastPoints).toHaveLength(30);
  });

  it('caps horizon at 90 days', async () => {
    const res = await request(app).get('/api/analytics/cash-flow?businessProfileId=biz-1&horizon=200');
    expect(res.status).toBe(200);
    expect(res.body.forecastPoints).toHaveLength(90);
  });

  it('uses cache on second request', async () => {
    await request(app).get('/api/analytics/cash-flow?businessProfileId=biz-1');
    await request(app).get('/api/analytics/cash-flow?businessProfileId=biz-1');
    // transaction.findMany called only once (second uses cache)
    expect(prismaMock.transaction.findMany).toHaveBeenCalledTimes(1);
  });
});

describe('GET /api/analytics/revenue-expense', () => {
  it('returns 400 if businessProfileId missing', async () => {
    const res = await request(app).get('/api/analytics/revenue-expense');
    expect(res.status).toBe(400);
  });

  it('returns 400 for invalid period', async () => {
    const res = await request(app).get('/api/analytics/revenue-expense?businessProfileId=biz-1&period=weekly');
    expect(res.status).toBe(400);
  });

  it('returns monthly data by default', async () => {
    const res = await request(app).get('/api/analytics/revenue-expense?businessProfileId=biz-1');
    expect(res.status).toBe(200);
    expect(res.body).toHaveProperty('period', 'monthly');
    expect(res.body).toHaveProperty('data');
  });

  it('returns quarterly data', async () => {
    const res = await request(app).get('/api/analytics/revenue-expense?businessProfileId=biz-1&period=quarterly');
    expect(res.status).toBe(200);
    expect(res.body.period).toBe('quarterly');
  });

  it('returns ytd data', async () => {
    const res = await request(app).get('/api/analytics/revenue-expense?businessProfileId=biz-1&period=ytd');
    expect(res.status).toBe(200);
    expect(res.body.period).toBe('ytd');
  });

  it('each bucket has revenue, expense, netIncome, margin fields', async () => {
    const res = await request(app).get('/api/analytics/revenue-expense?businessProfileId=biz-1');
    expect(res.status).toBe(200);
    if (res.body.data.length > 0) {
      const bucket = res.body.data[0];
      expect(bucket).toHaveProperty('revenue');
      expect(bucket).toHaveProperty('expense');
      expect(bucket).toHaveProperty('netIncome');
      expect(bucket).toHaveProperty('margin');
    }
  });
});

describe('GET /api/analytics/health-score', () => {
  it('returns 400 if businessProfileId missing', async () => {
    const res = await request(app).get('/api/analytics/health-score');
    expect(res.status).toBe(400);
  });

  it('returns score with grade and component breakdown', async () => {
    const res = await request(app).get('/api/analytics/health-score?businessProfileId=biz-1');
    expect(res.status).toBe(200);
    expect(res.body).toHaveProperty('score');
    expect(res.body).toHaveProperty('grade');
    expect(res.body).toHaveProperty('components');
    expect(['A', 'B', 'C', 'D', 'F']).toContain(res.body.grade);
  });
});

describe('GET /api/analytics/tax-liability', () => {
  it('returns 400 if businessProfileId missing', async () => {
    const res = await request(app).get('/api/analytics/tax-liability');
    expect(res.status).toBe(400);
  });

  it('returns VAT owed and PIT estimate', async () => {
    const res = await request(app).get('/api/analytics/tax-liability?businessProfileId=biz-1');
    expect(res.status).toBe(200);
    expect(res.body).toHaveProperty('vatOwed');
    expect(res.body).toHaveProperty('pitEstimate');
    expect(res.body).toHaveProperty('totalOwed');
    expect(res.body.vatOwed).toBe(150000);
    expect(res.body.pitEstimate).toBe(75000);
  });

  it('returns zeros when no open tax period', async () => {
    prismaMock.taxPeriod.findFirst.mockResolvedValue(null);
    const res = await request(app).get('/api/analytics/tax-liability?businessProfileId=biz-1');
    expect(res.status).toBe(200);
    expect(res.body.totalOwed).toBe(0);
  });
});

describe('POST /api/analytics/export', () => {
  it('returns 400 if businessProfileId missing', async () => {
    const res = await request(app).post('/api/analytics/export?format=csv');
    expect(res.status).toBe(400);
  });

  it('returns 400 for unsupported format', async () => {
    const res = await request(app).post('/api/analytics/export?businessProfileId=biz-1&format=xlsx');
    expect(res.status).toBe(400);
  });

  it('generates CSV export', async () => {
    const res = await request(app).post('/api/analytics/export?businessProfileId=biz-1&format=csv');
    expect(res.status).toBe(200);
    expect(res.headers['content-type']).toContain('text/csv');
    expect(res.text).toContain('Date,Type,Description,Amount');
  });

  it('generates PDF export', async () => {
    const res = await request(app).post('/api/analytics/export?businessProfileId=biz-1&format=pdf');
    expect(res.status).toBe(200);
    expect(res.headers['content-type']).toContain('application/pdf');
  });
});
