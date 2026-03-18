/**
 * Additional tests for taxPeriod.controller.ts
 *
 * Covers exportTaxSummaryPdf and uncovered error paths in existing handlers.
 */

import { describe, it, expect, vi, beforeEach } from 'vitest'
import request from 'supertest'

// ---------------------------------------------------------------------------
// Mock pdfkit before importing app
// ---------------------------------------------------------------------------

vi.mock('pdfkit', () => {
  function MockPDFDocument() {
    let _dest: any = null
    const self: any = {
      fontSize: vi.fn().mockReturnThis(),
      font: vi.fn().mockReturnThis(),
      fillColor: vi.fn().mockReturnThis(),
      text: vi.fn().mockReturnThis(),
      moveDown: vi.fn().mockReturnThis(),
      pipe: vi.fn((dest: any) => { _dest = dest }),
      end: vi.fn(() => {
        if (_dest) {
          _dest.write('%PDF-1.4 mock\n')
          _dest.end()
        }
      }),
    }
    return self
  }

  return { default: MockPDFDocument }
})

// ---------------------------------------------------------------------------
// Prisma mock
// ---------------------------------------------------------------------------

const mockPeriod = {
  id: 'period-1',
  businessProfileId: 'biz-1',
  type: 'MONTHLY' as const,
  year: 2026,
  month: 3,
  quarter: null,
  startDate: new Date('2026-03-01T00:00:00.000Z'),
  endDate: new Date('2026-03-31T00:00:00.000Z'),
  status: 'OPEN' as const,
  totalRevenue: 150000000,
  totalExpense: 50000000,
  netIncome: 100000000,
  vatRecord: null as any,
  pitRecord: null as any,
  transactions: [] as any[],
  createdAt: new Date(),
  updatedAt: new Date(),
}

const mockBusiness = {
  id: 'biz-1',
  taxCode: '0123456789',
  businessName: 'Tạp Hóa Lan',
  ownerName: 'Nguyễn Văn A',
  address: '123 Nguyễn Huệ, Q.1',
  vatMethod: 'DIRECT' as const,
  defaultVatRate: 1,
  businessType: 'trading',
}

const mockVatRecord = {
  id: 'vat-1',
  taxPeriodId: 'period-1',
  businessProfileId: 'biz-1',
  method: 'DIRECT' as const,
  totalRevenue: 150000000,
  taxableRevenue: 150000000,
  vatRate: 1,
  vatAmount: 1500000,
  inputVatAmount: 0,
  payableVatAmount: 1500000,
  dueDate: new Date('2026-04-30T00:00:00.000Z'),
  filedAt: null as any,
  notes: null,
}

const mockPitRecord = {
  id: 'pit-1',
  taxPeriodId: 'period-1',
  businessProfileId: 'biz-1',
  grossRevenue: 150000000,
  expenseDeductionRate: 40,
  deductibleExpenses: 60000000,
  taxableIncome: 90000000,
  pitRate: 0.5,
  pitAmount: 450000,
  dueDate: new Date('2026-04-30T00:00:00.000Z'),
  filedAt: null as any,
  notes: null,
}

const prismaMock = {
  taxPeriod: {
    findMany: vi.fn().mockResolvedValue([mockPeriod]),
    findFirst: vi.fn().mockResolvedValue(mockPeriod),
    create: vi.fn().mockResolvedValue(mockPeriod),
    update: vi.fn().mockResolvedValue(mockPeriod),
  },
  businessProfile: {
    findUnique: vi.fn().mockResolvedValue(mockBusiness),
  },
  vatRecord: {
    upsert: vi.fn().mockResolvedValue(mockVatRecord),
  },
  pitRecord: {
    upsert: vi.fn().mockResolvedValue(mockPitRecord),
  },
  $transaction: vi.fn(),
  $queryRaw: vi.fn().mockResolvedValue([{ '?column?': 1 }]),
  $connect: vi.fn().mockResolvedValue(undefined),
  $disconnect: vi.fn().mockResolvedValue(undefined),
}

vi.mock('../config/database', () => ({ default: prismaMock }))

const { default: app } = await import('../app')

const BASE = '/api/businesses/biz-1/tax-periods'

beforeEach(() => {
  vi.clearAllMocks()
  prismaMock.taxPeriod.findMany.mockResolvedValue([mockPeriod])
  prismaMock.taxPeriod.findFirst.mockResolvedValue(mockPeriod)
  prismaMock.taxPeriod.create.mockResolvedValue(mockPeriod)
  prismaMock.taxPeriod.update.mockResolvedValue(mockPeriod)
  prismaMock.businessProfile.findUnique.mockResolvedValue(mockBusiness)
  prismaMock.vatRecord.upsert.mockResolvedValue(mockVatRecord)
  prismaMock.pitRecord.upsert.mockResolvedValue(mockPitRecord)
  prismaMock.$transaction.mockImplementation(
    async (fn: (trx: typeof prismaMock) => Promise<unknown>) => fn(prismaMock),
  )
  prismaMock.$queryRaw.mockResolvedValue([{ '?column?': 1 }])
})

// ===========================================================================
// exportTaxSummaryPdf — success paths
// ===========================================================================

describe('GET /businesses/:businessId/tax-periods/:periodId/summary/pdf', () => {
  it('streams PDF with tax summary for MONTHLY period', async () => {
    const periodWithData = {
      ...mockPeriod,
      vatRecord: mockVatRecord,
      pitRecord: mockPitRecord,
      transactions: [
        { type: 'REVENUE', totalAmount: 150000000, vatAmount: 1500000 },
        { type: 'EXPENSE', totalAmount: 50000000, vatAmount: 0 },
      ],
    }
    prismaMock.taxPeriod.findFirst.mockResolvedValue(periodWithData)

    const res = await request(app).get(`${BASE}/period-1/summary/pdf`)

    expect(res.status).toBe(200)
    expect(res.headers['content-type']).toMatch(/pdf/)
    expect(res.headers['content-disposition']).toMatch(/attachment/)
  })

  it('streams PDF with no VAT/PIT records (not yet calculated)', async () => {
    const periodNoRecords = {
      ...mockPeriod,
      vatRecord: null,
      pitRecord: null,
      transactions: [],
    }
    prismaMock.taxPeriod.findFirst.mockResolvedValue(periodNoRecords)

    const res = await request(app).get(`${BASE}/period-1/summary/pdf`)

    expect(res.status).toBe(200)
  })

  it('streams PDF for QUARTERLY period (Q label)', async () => {
    const quarterlyPeriod = {
      ...mockPeriod,
      type: 'QUARTERLY' as const,
      month: null,
      quarter: 1,
      vatRecord: mockVatRecord,
      pitRecord: mockPitRecord,
      transactions: [],
    }
    prismaMock.taxPeriod.findFirst.mockResolvedValue(quarterlyPeriod)

    const res = await request(app).get(`${BASE}/period-1/summary/pdf`)

    expect(res.status).toBe(200)
  })

  it('streams PDF for ANNUAL period', async () => {
    const annualPeriod = {
      ...mockPeriod,
      type: 'ANNUAL' as const,
      month: null,
      quarter: null,
      vatRecord: mockVatRecord,
      pitRecord: { ...mockPitRecord, filedAt: new Date('2026-04-01') },
      transactions: [],
    }
    prismaMock.taxPeriod.findFirst.mockResolvedValue(annualPeriod)

    const res = await request(app).get(`${BASE}/period-1/summary/pdf`)

    expect(res.status).toBe(200)
  })

  it('returns 404 when period not found', async () => {
    prismaMock.taxPeriod.findFirst.mockResolvedValue(null)
    prismaMock.businessProfile.findUnique.mockResolvedValue(mockBusiness)

    const res = await request(app).get(`${BASE}/nonexistent/summary/pdf`)

    expect(res.status).toBe(404)
  })

  it('returns 404 when business not found', async () => {
    prismaMock.taxPeriod.findFirst.mockResolvedValue(mockPeriod)
    prismaMock.businessProfile.findUnique.mockResolvedValue(null)

    const res = await request(app).get(`${BASE}/period-1/summary/pdf`)

    expect(res.status).toBe(404)
  })

  it('includes VAT filed date when filedAt is set', async () => {
    const periodWithFiled = {
      ...mockPeriod,
      vatRecord: { ...mockVatRecord, filedAt: new Date('2026-04-05') },
      pitRecord: mockPitRecord,
      transactions: [],
    }
    prismaMock.taxPeriod.findFirst.mockResolvedValue(periodWithFiled)

    const res = await request(app).get(`${BASE}/period-1/summary/pdf`)

    expect(res.status).toBe(200)
  })
})

// ===========================================================================
// Error path coverage for existing handlers
// ===========================================================================

describe('listTaxPeriods — error handling', () => {
  it('calls next(err) on DB error', async () => {
    prismaMock.taxPeriod.findMany.mockRejectedValue(new Error('DB error'))

    const res = await request(app).get(`${BASE}?businessId=biz-1`)
    expect(res.status).toBeGreaterThanOrEqual(400)
  })
})

describe('createTaxPeriod — validation and error paths', () => {
  it('returns 400 when required fields are missing', async () => {
    const res = await request(app)
      .post(BASE)
      .send({ year: 2026 }) // missing type, startDate, endDate

    expect(res.status).toBe(400)
  })

  it('returns 400 when QUARTERLY period has no quarter', async () => {
    const res = await request(app)
      .post(BASE)
      .send({ type: 'QUARTERLY', year: 2026, startDate: '2026-01-01', endDate: '2026-03-31' })

    expect(res.status).toBe(400)
  })

  it('returns 400 when MONTHLY period has no month', async () => {
    const res = await request(app)
      .post(BASE)
      .send({ type: 'MONTHLY', year: 2026, startDate: '2026-03-01', endDate: '2026-03-31' })

    expect(res.status).toBe(400)
  })

  it('calls next(err) on DB error during create', async () => {
    prismaMock.taxPeriod.create.mockRejectedValue(new Error('DB error'))

    const res = await request(app)
      .post(BASE)
      .send({ type: 'MONTHLY', year: 2026, month: 3, startDate: '2026-03-01', endDate: '2026-03-31' })

    expect(res.status).toBeGreaterThanOrEqual(400)
  })
})

describe('getTaxPeriod — error handling', () => {
  it('calls next(err) on DB error', async () => {
    prismaMock.taxPeriod.findFirst.mockRejectedValue(new Error('DB error'))

    const res = await request(app).get(`${BASE}/period-1`)
    expect(res.status).toBeGreaterThanOrEqual(400)
  })
})

describe('updateTaxPeriod — error handling', () => {
  it('calls next(err) on DB error', async () => {
    prismaMock.taxPeriod.findFirst.mockResolvedValue(mockPeriod)
    prismaMock.taxPeriod.update.mockRejectedValue(new Error('DB error'))

    const res = await request(app)
      .patch(`${BASE}/period-1`)
      .send({ status: 'CLOSED' })

    expect(res.status).toBeGreaterThanOrEqual(400)
  })
})

describe('calculateTaxDeclaration — additional paths', () => {
  it('uses custom dueDate when provided', async () => {
    prismaMock.taxPeriod.findFirst.mockResolvedValue(mockPeriod)
    prismaMock.businessProfile.findUnique.mockResolvedValue(mockBusiness)
    prismaMock.$transaction.mockImplementation(
      async (fn: (trx: typeof prismaMock) => Promise<unknown>) => fn(prismaMock),
    )
    prismaMock.vatRecord.upsert.mockResolvedValue(mockVatRecord)
    prismaMock.pitRecord.upsert.mockResolvedValue(mockPitRecord)

    const res = await request(app)
      .post(`${BASE}/period-1/calculate`)
      .send({ vatRate: 1, pitRate: 0.5, dueDate: '2026-04-30', notes: 'Test' })

    expect(res.status).toBe(200)
    expect(res.body.data.vat.vatRate).toBe(1)
  })

  it('calculates with inputVatAmount deduction', async () => {
    prismaMock.taxPeriod.findFirst.mockResolvedValue(mockPeriod)
    prismaMock.businessProfile.findUnique.mockResolvedValue(mockBusiness)
    prismaMock.$transaction.mockImplementation(
      async (fn: (trx: typeof prismaMock) => Promise<unknown>) => fn(prismaMock),
    )
    prismaMock.vatRecord.upsert.mockResolvedValue(mockVatRecord)
    prismaMock.pitRecord.upsert.mockResolvedValue(mockPitRecord)

    const res = await request(app)
      .post(`${BASE}/period-1/calculate`)
      .send({ vatRate: 1, inputVatAmount: 500000 })

    expect(res.status).toBe(200)
    expect(res.body.data.vat.inputVatAmount).toBe(500000)
  })
})
