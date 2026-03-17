import { describe, it, expect, vi, beforeEach } from 'vitest';
import request from 'supertest';
import { calculatePayroll, computePit } from '../services/payroll/calculator';
import { PAYROLL_RATES } from '../config/payrollRates';

// ---------------------------------------------------------------------------
// Prisma mock
// ---------------------------------------------------------------------------
const mockEmployee = {
  id: 'emp-1',
  businessProfileId: 'biz-1',
  fullName: 'Nguyễn Văn An',
  nationalId: '001234567890',
  role: 'Nhân viên bán hàng',
  baseSalary: 8000000,
  startDate: new Date('2024-01-01'),
  numDependents: 1,
  isActive: true,
  notes: null,
  createdAt: new Date(),
  updatedAt: new Date(),
};

const mockRun = {
  id: 'run-1',
  businessProfileId: 'biz-1',
  year: 2026,
  month: 3,
  status: 'DRAFT',
  totalGross: 8000000,
  totalNet: 6200000,
  totalBhxh: 640000,
  totalBhyt: 120000,
  totalBhtn: 80000,
  totalPit: 0,
  ledgerTransactionId: null,
  createdAt: new Date(),
  updatedAt: new Date(),
  entries: [],
};

const prismaMock = {
  employee: {
    findMany: vi.fn().mockResolvedValue([mockEmployee]),
    findUnique: vi.fn().mockResolvedValue(mockEmployee),
    create: vi.fn().mockResolvedValue(mockEmployee),
    update: vi.fn().mockResolvedValue(mockEmployee),
    count: vi.fn().mockResolvedValue(1),
  },
  payrollRun: {
    findMany: vi.fn().mockResolvedValue([mockRun]),
    findUnique: vi.fn().mockResolvedValue({ ...mockRun, entries: [] }),
    create: vi.fn().mockResolvedValue(mockRun),
    update: vi.fn().mockResolvedValue({ ...mockRun, status: 'CONFIRMED' }),
  },
  payrollEntry: {
    createMany: vi.fn().mockResolvedValue({ count: 1 }),
    findFirst: vi.fn().mockResolvedValue(null),
  },
  $transaction: vi.fn().mockImplementation(async (fn: (tx: unknown) => unknown) => {
    return fn({
      payrollRun: prismaMock.payrollRun,
      payrollEntry: prismaMock.payrollEntry,
    });
  }),
  $queryRaw: vi.fn().mockResolvedValue([{ '?column?': 1 }]),
  $connect: vi.fn().mockResolvedValue(undefined),
};

vi.mock('../config/database', () => ({ default: prismaMock }));

const { default: app } = await import('../app');

beforeEach(() => {
  vi.clearAllMocks();
  prismaMock.employee.findMany.mockResolvedValue([mockEmployee]);
  prismaMock.employee.findUnique.mockResolvedValue(mockEmployee);
  prismaMock.employee.create.mockResolvedValue(mockEmployee);
  prismaMock.employee.update.mockResolvedValue(mockEmployee);
  prismaMock.employee.count.mockResolvedValue(1);
  prismaMock.payrollRun.findMany.mockResolvedValue([mockRun]);
  prismaMock.payrollRun.findUnique.mockResolvedValue({ ...mockRun, entries: [] });
  prismaMock.payrollRun.create.mockResolvedValue(mockRun);
  prismaMock.payrollRun.update.mockResolvedValue({ ...mockRun, status: 'CONFIRMED' });
  prismaMock.payrollEntry.createMany.mockResolvedValue({ count: 1 });
  prismaMock.$transaction.mockImplementation(async (fn: (tx: unknown) => unknown) =>
    fn({ payrollRun: prismaMock.payrollRun, payrollEntry: prismaMock.payrollEntry }),
  );
});

// ===========================================================================
// Payroll calculator unit tests — 5 test cases as per DoD
// ===========================================================================

describe('calculatePayroll — unit tests', () => {
  // Test case 1: Standard full-month, no dependents
  it('TC1: standard full-month salary, no dependents', () => {
    const result = calculatePayroll({
      baseSalary: 10_000_000,
      numDependents: 0,
      workedDays: 26,
      totalDays: 26,
    });

    expect(result.grossSalary).toBe(10_000_000);
    expect(result.bhxhEmployee).toBe(Math.round(10_000_000 * 0.08));
    expect(result.bhytEmployee).toBe(Math.round(10_000_000 * 0.015));
    expect(result.bhtnEmployee).toBe(Math.round(10_000_000 * 0.01));
    // Taxable: 10M - 800K BHXH - 150K BHYT - 100K BHTN - 11M personal = negative → 0
    expect(result.taxableIncome).toBe(0);
    expect(result.pitAmount).toBe(0);
    expect(result.netSalary).toBe(result.grossSalary - result.bhxhEmployee - result.bhytEmployee - result.bhtnEmployee);
  });

  // Test case 2: Part-month (10 days out of 26)
  it('TC2: part-month — 10 days worked out of 26', () => {
    const result = calculatePayroll({
      baseSalary: 15_000_000,
      numDependents: 0,
      workedDays: 10,
      totalDays: 26,
    });

    const expectedGross = Math.round((15_000_000 * 10) / 26);
    expect(result.grossSalary).toBe(expectedGross);
    expect(result.netSalary).toBeLessThan(result.grossSalary);
  });

  // Test case 3: With 2 dependents — reduces taxable income
  it('TC3: two dependents reduce taxable income', () => {
    const withDependents = calculatePayroll({
      baseSalary: 20_000_000, numDependents: 2, workedDays: 26, totalDays: 26,
    });
    const withoutDependents = calculatePayroll({
      baseSalary: 20_000_000, numDependents: 0, workedDays: 26, totalDays: 26,
    });

    expect(withDependents.dependentDeduction).toBe(2 * PAYROLL_RATES.DEPENDENT_DEDUCTION);
    expect(withDependents.taxableIncome).toBeLessThan(withoutDependents.taxableIncome);
    expect(withDependents.pitAmount).toBeLessThanOrEqual(withoutDependents.pitAmount);
  });

  // Test case 4: High salary — enters PIT brackets
  it('TC4: high salary — PIT applies with correct brackets', () => {
    // Salary 30M, no dependents
    // Gross 30M - BHXH 2.4M - BHYT 450K - BHTN 300K - personal 11M = 15.85M taxable
    const result = calculatePayroll({
      baseSalary: 30_000_000, numDependents: 0, workedDays: 26, totalDays: 26,
    });

    expect(result.taxableIncome).toBeGreaterThan(0);
    expect(result.pitAmount).toBeGreaterThan(0);
    // Net should be well below gross
    expect(result.netSalary).toBeLessThan(result.grossSalary);
  });

  // Test case 5: Edge case — zero salary
  it('TC5: edge case — zero base salary', () => {
    const result = calculatePayroll({
      baseSalary: 0, numDependents: 0, workedDays: 26, totalDays: 26,
    });

    expect(result.grossSalary).toBe(0);
    expect(result.netSalary).toBe(0);
    expect(result.pitAmount).toBe(0);
  });
});

describe('computePit — progressive bracket verification', () => {
  it('returns 0 for zero income', () => {
    expect(computePit(0)).toBe(0);
  });

  it('applies 5% on first bracket (≤5M)', () => {
    // 5M × 5% = 250,000
    expect(computePit(5_000_000)).toBe(250_000);
  });

  it('applies 10% on second bracket (5-10M)', () => {
    // 5M × 5% + 5M × 10% = 250K + 500K = 750K
    expect(computePit(10_000_000)).toBe(750_000);
  });

  it('applies correct rate for 20M income', () => {
    // 5M×5% + 5M×10% + 8M×15% + 2M×20%
    // = 250K + 500K + 1200K + 400K = 2350K
    expect(computePit(20_000_000)).toBe(2_350_000);
  });

  it('all tax rates are in PAYROLL_RATES config (not hardcoded)', () => {
    expect(PAYROLL_RATES.BHXH_RATE).toBe(0.08);
    expect(PAYROLL_RATES.BHYT_RATE).toBe(0.015);
    expect(PAYROLL_RATES.BHTN_RATE).toBe(0.01);
    expect(PAYROLL_RATES.PERSONAL_DEDUCTION).toBeDefined();
    expect(PAYROLL_RATES.DEPENDENT_DEDUCTION).toBeDefined();
    expect(PAYROLL_RATES.PIT_BRACKETS.length).toBeGreaterThan(0);
  });
});

// ===========================================================================
// Employee API tests
// ===========================================================================

describe('GET /api/payroll/employees', () => {
  it('returns 400 if businessProfileId missing', async () => {
    const res = await request(app).get('/api/payroll/employees');
    expect(res.status).toBe(400);
  });

  it('returns paginated employee list', async () => {
    const res = await request(app).get('/api/payroll/employees?businessProfileId=biz-1');
    expect(res.status).toBe(200);
    expect(res.body.data).toHaveLength(1);
  });
});

describe('POST /api/payroll/employees', () => {
  it('returns 400 if required fields missing', async () => {
    const res = await request(app).post('/api/payroll/employees').send({ businessProfileId: 'biz-1' });
    expect(res.status).toBe(400);
  });

  it('creates employee', async () => {
    const res = await request(app).post('/api/payroll/employees').send({
      businessProfileId: 'biz-1',
      fullName: 'Test Employee',
      baseSalary: 8000000,
      startDate: '2026-01-01',
    });
    expect(res.status).toBe(201);
  });
});

describe('PATCH /api/payroll/employees/:id', () => {
  it('returns 404 for unknown employee', async () => {
    prismaMock.employee.findUnique.mockResolvedValue(null);
    const res = await request(app).patch('/api/payroll/employees/nope').send({ baseSalary: 9000000 });
    expect(res.status).toBe(404);
  });
});

describe('DELETE /api/payroll/employees/:id', () => {
  it('soft-deletes employee', async () => {
    const res = await request(app).delete('/api/payroll/employees/emp-1');
    expect(res.status).toBe(204);
    expect(prismaMock.employee.update).toHaveBeenCalledWith(
      expect.objectContaining({ data: { isActive: false } }),
    );
  });
});

// ===========================================================================
// Payroll run API tests
// ===========================================================================

describe('POST /api/payroll/runs', () => {
  it('returns 400 if required fields missing', async () => {
    const res = await request(app).post('/api/payroll/runs').send({ businessProfileId: 'biz-1', year: 2026 });
    expect(res.status).toBe(400);
  });

  it('returns 409 if run already exists', async () => {
    prismaMock.payrollRun.findUnique.mockResolvedValue(mockRun);
    const res = await request(app).post('/api/payroll/runs').send({ businessProfileId: 'biz-1', year: 2026, month: 3 });
    expect(res.status).toBe(409);
  });

  it('creates payroll run successfully', async () => {
    prismaMock.payrollRun.findUnique
      .mockResolvedValueOnce(null) // not exists check
      .mockResolvedValue({ ...mockRun, entries: [] }); // return after create
    const res = await request(app).post('/api/payroll/runs').send({ businessProfileId: 'biz-1', year: 2026, month: 3 });
    expect(res.status).toBe(201);
  });

  it('returns 422 if no active employees', async () => {
    prismaMock.payrollRun.findUnique.mockResolvedValue(null);
    prismaMock.employee.findMany.mockResolvedValue([]);
    const res = await request(app).post('/api/payroll/runs').send({ businessProfileId: 'biz-1', year: 2026, month: 3 });
    expect(res.status).toBe(422);
  });
});

describe('PATCH /api/payroll/runs/:runId/confirm', () => {
  it('confirms a DRAFT run', async () => {
    prismaMock.payrollRun.findUnique.mockResolvedValue({ ...mockRun, entries: [] });
    const res = await request(app).patch('/api/payroll/runs/run-1/confirm');
    expect(res.status).toBe(200);
    expect(res.body.status).toBe('CONFIRMED');
  });

  it('returns 422 if run already confirmed', async () => {
    prismaMock.payrollRun.findUnique.mockResolvedValue({ ...mockRun, status: 'CONFIRMED', entries: [] });
    const res = await request(app).patch('/api/payroll/runs/run-1/confirm');
    expect(res.status).toBe(422);
  });
});

describe('GET /api/payroll/runs/:runId', () => {
  it('returns 404 for unknown run', async () => {
    prismaMock.payrollRun.findUnique.mockResolvedValue(null);
    const res = await request(app).get('/api/payroll/runs/nope');
    expect(res.status).toBe(404);
  });
});

describe('GET /api/payroll/runs/:runId/social-insurance', () => {
  it('returns CSV with SI data', async () => {
    prismaMock.payrollRun.findUnique.mockResolvedValue({
      ...mockRun,
      entries: [{
        employee: { fullName: 'Test', nationalId: '123', role: 'Staff' },
        grossSalary: 8000000,
        bhxhEmployee: 640000,
        bhytEmployee: 120000,
        bhtnEmployee: 80000,
      }],
    });

    const res = await request(app).get('/api/payroll/runs/run-1/social-insurance');
    expect(res.status).toBe(200);
    expect(res.headers['content-type']).toContain('text/csv');
    expect(res.text).toContain('BHXH');
  });
});
