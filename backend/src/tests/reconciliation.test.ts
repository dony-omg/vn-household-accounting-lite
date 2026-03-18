/**
 * Unit tests for reconciliation.engine.ts — reconcileImport function
 *
 * Tests the full reconciliation loop with mocked Prisma.
 * computeMatchScore is already tested in bank.test.ts.
 */

import { describe, it, expect, vi, beforeEach } from 'vitest'
import {
  reconcileImport,
  computeMatchScore,
  MATCH_THRESHOLD,
} from '../services/bank/reconciliation.engine'

// ---------------------------------------------------------------------------
// Helpers
// ---------------------------------------------------------------------------

function makeRawTxn(overrides: Partial<{
  id: string; importId: string; date: string; amount: number; description: string; reconciliationStatus: string
}> = {}) {
  return {
    id: 'raw-1',
    importId: 'imp-1',
    businessProfileId: 'biz-1',
    bankId: 'VCB',
    bankRef: 'FT001',
    date: new Date('2026-03-10'),
    description: 'Chuyen tien ABC',
    amount: 1000000,
    balance: 5000000,
    rawRow: {},
    reconciliationStatus: 'UNMATCHED',
    matchedTransactionId: null,
    matchScore: null,
    createdAt: new Date(),
    updatedAt: new Date(),
    ...overrides,
  }
}

function makeExistingTxn(overrides: Partial<{
  id: string; amount: number; totalAmount: number; date: Date; description: string
}> = {}) {
  return {
    id: 'tx-1',
    amount: 1000000,
    totalAmount: 1000000,
    date: new Date('2026-03-10'),
    description: 'Mua hang ABC chuyen tien',
    ...overrides,
  }
}

function makePrisma(rawTxns: any[], existingTxns: any[]) {
  return {
    rawBankTransaction: {
      findMany: vi.fn().mockResolvedValue(rawTxns),
      update: vi.fn().mockResolvedValue({}),
    },
    transaction: {
      findMany: vi.fn().mockResolvedValue(existingTxns),
    },
  }
}

beforeEach(() => {
  vi.clearAllMocks()
})

// ===========================================================================
// reconcileImport
// ===========================================================================

describe('reconcileImport', () => {
  it('returns 0/0 when no unmatched raw transactions', async () => {
    const prisma = makePrisma([], []) as any
    const result = await reconcileImport(prisma, 'imp-1', 'biz-1')
    expect(result).toEqual({ matched: 0, unmatched: 0 })
    expect(prisma.transaction.findMany).not.toHaveBeenCalled()
  })

  it('matches raw transaction to exact existing transaction', async () => {
    const raw = makeRawTxn()
    const existing = makeExistingTxn()
    const prisma = makePrisma([raw], [existing]) as any

    const result = await reconcileImport(prisma, 'imp-1', 'biz-1')

    expect(result.matched).toBe(1)
    expect(result.unmatched).toBe(0)
    expect(prisma.rawBankTransaction.update).toHaveBeenCalledWith(
      expect.objectContaining({
        data: expect.objectContaining({
          reconciliationStatus: 'MATCHED',
          matchedTransactionId: 'tx-1',
        }),
      })
    )
  })

  it('leaves transaction unmatched when score below threshold', async () => {
    const raw = makeRawTxn({
      amount: 999,
      description: 'xyz foo bar',
      date: new Date('2025-01-01'),
    })
    const existing = makeExistingTxn({
      amount: 5000000,
      totalAmount: 5000000,
      date: new Date('2026-12-31'),
      description: 'unrelated payment abc',
    })
    const prisma = makePrisma([raw], [existing]) as any

    const result = await reconcileImport(prisma, 'imp-1', 'biz-1')

    expect(result.matched).toBe(0)
    expect(result.unmatched).toBe(1)
    expect(prisma.rawBankTransaction.update).not.toHaveBeenCalled()
  })

  it('handles multiple raw transactions with mixed match results', async () => {
    const raw1 = makeRawTxn({ id: 'raw-1', amount: 1000000, description: 'Chuyen tien ABC', date: new Date('2026-03-10') })
    const raw2 = makeRawTxn({ id: 'raw-2', amount: 9999999, description: 'Totally different', date: new Date('2025-01-01') })

    const existing = makeExistingTxn({ id: 'tx-1', amount: 1000000, totalAmount: 1000000, date: new Date('2026-03-10'), description: 'Mua hang ABC' })
    const prisma = makePrisma([raw1, raw2], [existing]) as any

    const result = await reconcileImport(prisma, 'imp-1', 'biz-1')

    expect(result.matched).toBe(1)
    expect(result.unmatched).toBe(1)
  })

  it('selects the best-scoring transaction when multiple candidates exist', async () => {
    const raw = makeRawTxn({ amount: 1000000, date: new Date('2026-03-10'), description: 'ABC payment' })
    const tx1 = makeExistingTxn({ id: 'tx-1', totalAmount: 1000000, date: new Date('2026-03-10'), description: 'ABC payment exact' })
    const tx2 = makeExistingTxn({ id: 'tx-2', totalAmount: 1000000, date: new Date('2026-03-12'), description: 'Different' })
    const prisma = makePrisma([raw], [tx1, tx2]) as any

    const result = await reconcileImport(prisma, 'imp-1', 'biz-1')

    expect(result.matched).toBe(1)
    // tx1 should be chosen (better date + description match)
    expect(prisma.rawBankTransaction.update).toHaveBeenCalledWith(
      expect.objectContaining({ data: expect.objectContaining({ matchedTransactionId: 'tx-1' }) })
    )
  })

  it('queries existing transactions with correct date window (±3 days)', async () => {
    const raw = makeRawTxn({ date: new Date('2026-03-10') })
    const prisma = makePrisma([raw], []) as any

    await reconcileImport(prisma, 'imp-1', 'biz-1')

    expect(prisma.transaction.findMany).toHaveBeenCalledWith(
      expect.objectContaining({
        where: expect.objectContaining({
          businessProfileId: 'biz-1',
          date: expect.objectContaining({ gte: expect.any(Date), lte: expect.any(Date) }),
        }),
      })
    )
  })

  it('handles empty existing transactions (all unmatched)', async () => {
    const raw = makeRawTxn()
    const prisma = makePrisma([raw], []) as any

    const result = await reconcileImport(prisma, 'imp-1', 'biz-1')
    expect(result.matched).toBe(0)
    expect(result.unmatched).toBe(1)
  })
})

// ===========================================================================
// Additional computeMatchScore edge cases
// ===========================================================================

describe('computeMatchScore — edge cases', () => {
  const baseDate = new Date('2026-03-10')
  const raw = { amount: 1000000, date: baseDate, description: 'Chuyen tien ABC' }

  it('uses totalAmount when available, not amount', () => {
    const tx = { id: 'tx-1', amount: 500000, totalAmount: 1000000, date: baseDate, description: 'ABC chuyen' }
    const score = computeMatchScore(raw, tx)
    // Should match on totalAmount (40 pts amount + 40 pts date)
    expect(score).toBeGreaterThanOrEqual(80)
  })

  it('handles negative amounts (signed bank transactions)', () => {
    const rawNeg = { amount: -1000000, date: baseDate, description: 'thu tien' }
    const tx = { id: 'tx-1', amount: 1000000, totalAmount: 1000000, date: baseDate, description: 'thu tien' }
    const score = computeMatchScore(rawNeg, tx)
    // Compares absolute values
    expect(score).toBeGreaterThan(MATCH_THRESHOLD)
  })

  it('awards 30 pts for 1-day date difference', () => {
    const raw1 = { amount: 1000000, date: new Date('2026-03-11'), description: 'xyz' }
    const tx = { id: 'tx-1', amount: 1000000, totalAmount: 1000000, date: baseDate, description: 'abc' }
    const score = computeMatchScore(raw1, tx)
    // amount (40) + date 1-day off (30) = 70
    expect(score).toBe(70)
  })

  it('awards 10 pts for 2-day date difference', () => {
    const raw2 = { amount: 1000000, date: new Date('2026-03-12'), description: 'xyz' }
    const tx = { id: 'tx-1', amount: 1000000, totalAmount: 1000000, date: baseDate, description: 'abc' }
    const score = computeMatchScore(raw2, tx)
    // amount (40) + date 2-day off (10) = 50
    expect(score).toBe(50)
  })

  it('awards 5 pts for 3-day date difference', () => {
    const raw3 = { amount: 1000000, date: new Date('2026-03-13'), description: 'xyz' }
    const tx = { id: 'tx-1', amount: 1000000, totalAmount: 1000000, date: baseDate, description: 'abc' }
    const score = computeMatchScore(raw3, tx)
    // amount (40) + date 3-day off (5) = 45
    expect(score).toBe(45)
  })

  it('gives 0 date points beyond 3-day window', () => {
    const raw4 = { amount: 1000000, date: new Date('2026-03-15'), description: 'xyz' }
    const tx = { id: 'tx-1', amount: 1000000, totalAmount: 1000000, date: baseDate, description: 'abc' }
    const score = computeMatchScore(raw4, tx)
    // amount (40) + date >3 days (0) = 40
    expect(score).toBe(40)
  })

  it('gives description similarity points for partial keyword match', () => {
    const rawDesc = { amount: 1000000, date: baseDate, description: 'Chuyen tien mua hang the company' }
    const tx = { id: 'tx-1', amount: 1000000, totalAmount: 1000000, date: baseDate, description: 'Mua hang the company payment' }
    const score = computeMatchScore(rawDesc, tx)
    // Should get partial description points
    expect(score).toBeGreaterThan(80)
  })
})
