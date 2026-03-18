/**
 * Targeted tests to cover remaining coverage gaps.
 * Covers: cache.ts, healthScore.ts, taxCalendar.service.ts
 */

import { describe, it, expect, vi } from 'vitest'

// ===========================================================================
// TtlCache — analyticsCache
// ===========================================================================

describe('analyticsCache — TTL cache', () => {
  it('returns undefined for expired entries and removes them', async () => {
    const { analyticsCache } = await import('../services/analytics/cache')

    analyticsCache.set('expiry-test', 'value', 1) // 1ms TTL
    // Wait for it to expire
    await new Promise((r) => setTimeout(r, 5))
    const result = analyticsCache.get('expiry-test')
    expect(result).toBeUndefined()
  })

  it('delete removes a cached entry', async () => {
    const { analyticsCache } = await import('../services/analytics/cache')

    analyticsCache.set('del-test', 42)
    analyticsCache.delete('del-test')
    expect(analyticsCache.get('del-test')).toBeUndefined()
  })

  it('returns cached value within TTL', async () => {
    const { analyticsCache } = await import('../services/analytics/cache')

    analyticsCache.set('valid-key', 'hello', 60000)
    expect(analyticsCache.get('valid-key')).toBe('hello')
    analyticsCache.delete('valid-key') // cleanup
  })
})

// ===========================================================================
// computeTaxDeadlines — MONTHLY regime (lines 40, 65)
// ===========================================================================

describe('computeTaxDeadlines — MONTHLY regime', () => {
  it('returns monthly VAT deadlines', async () => {
    const { computeTaxDeadlines } = await import('../services/notifications/taxCalendar.service')
    const deadlines = computeTaxDeadlines('MONTHLY', 3)
    expect(deadlines.length).toBeGreaterThan(0)
    expect(deadlines[0].type).toBe('MONTHLY')
    expect(deadlines[0].label).toContain('Khai thuế GTGT')
  })

  it('skips past monthly deadlines', async () => {
    const { computeTaxDeadlines } = await import('../services/notifications/taxCalendar.service')
    const refDate = new Date('2026-03-18')
    const deadlines = computeTaxDeadlines('MONTHLY', 6, refDate)
    expect(deadlines.every((d) => d.dueDate >= refDate)).toBe(true)
  })
})

// ===========================================================================
// computeHealthScore — grade paths C, D, F (lines 73-75)
// ===========================================================================

describe('computeHealthScore — all grade paths', () => {
  it('returns grade A for score >= 80', async () => {
    const { computeHealthScore } = await import('../services/analytics/healthScore')
    // High revenue, low expenses, growth → score 100 → A
    const result = computeHealthScore({ currentRevenue: 200, currentExpenses: 50, priorRevenue: 100, priorExpenses: 60 })
    expect(result.grade).toBe('A')
    expect(result.score).toBeGreaterThanOrEqual(80)
  })

  it('returns grade B for scores 65-79', async () => {
    const { computeHealthScore } = await import('../services/analytics/healthScore')
    // liquidityScore=22 + marginScore=33 + growthScore=17 = 72 → B
    const result = computeHealthScore({ currentRevenue: 100, currentExpenses: 75, priorRevenue: 100, priorExpenses: 70 })
    expect(result.grade).toBe('B')
    expect(result.score).toBe(72)
  })

  it('returns grade C for scores 50-64', async () => {
    const { computeHealthScore } = await import('../services/analytics/healthScore')
    // liquidityScore=19 + marginScore=25 + growthScore=17 = 61 → C
    const result = computeHealthScore({ currentRevenue: 100, currentExpenses: 85, priorRevenue: 100, priorExpenses: 80 })
    expect(result.grade).toBe('C')
    expect(result.score).toBeGreaterThanOrEqual(50)
    expect(result.score).toBeLessThan(65)
  })

  it('returns grade D for scores 35-49', async () => {
    const { computeHealthScore } = await import('../services/analytics/healthScore')
    // liquidityScore=13 + marginScore=0 + growthScore=34 = 47 → D
    const result = computeHealthScore({ currentRevenue: 100, currentExpenses: 130, priorRevenue: 90, priorExpenses: 100 })
    expect(result.grade).toBe('D')
    expect(result.score).toBe(47)
  })

  it('returns grade F for scores below 35', async () => {
    const { computeHealthScore } = await import('../services/analytics/healthScore')
    // Severe loss, no growth → score near 0 → F
    const result = computeHealthScore({ currentRevenue: 10, currentExpenses: 200, priorRevenue: 100, priorExpenses: 50 })
    expect(result.grade).toBe('F')
    expect(result.score).toBeLessThan(35)
  })
})
