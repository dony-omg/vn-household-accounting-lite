/**
 * Unit tests for the VN Household Business Tax Calculation Engine
 *
 * Validates VAT and PIT calculations per:
 *   - Circular 40/2021/TT-BTC (household business flat-rate tax)
 *   - Circular 88/2021/TT-BTC (amendments)
 *
 * Revenue threshold for exemption: 100,000,000 VND/year
 * All amounts in VND; rates expressed as decimals (e.g. 0.01 = 1%).
 */
import { describe, it, expect } from 'vitest'
import {
  calculateTax,
  REVENUE_THRESHOLD,
  TAX_RATES,
  type TaxCalculationInput,
} from '../services/taxCalculation'

// ---------------------------------------------------------------------------
// Revenue threshold exemption
// ---------------------------------------------------------------------------
describe('Revenue threshold exemption (< 100,000,000 VND)', () => {
  it('exempts businesses with revenue of exactly 0 VND', () => {
    const result = calculateTax({ annualRevenue: 0, businessType: 'trading' })
    expect(result.isExempt).toBe(true)
    expect(result.vatAmount).toBe(0)
    expect(result.pitAmount).toBe(0)
    expect(result.totalTax).toBe(0)
  })

  it('exempts businesses with revenue just below the threshold (99,999,999 VND)', () => {
    const result = calculateTax({ annualRevenue: 99_999_999, businessType: 'services' })
    expect(result.isExempt).toBe(true)
    expect(result.totalTax).toBe(0)
  })

  it('exempts businesses with revenue equal to threshold minus 1 VND for each type', () => {
    const types: TaxCalculationInput['businessType'][] = ['trading', 'services', 'construction', 'other']
    for (const businessType of types) {
      const result = calculateTax({ annualRevenue: REVENUE_THRESHOLD - 1, businessType })
      expect(result.isExempt).toBe(true)
      expect(result.totalTax).toBe(0)
    }
  })

  it('does NOT exempt businesses at exactly the threshold (100,000,000 VND)', () => {
    const result = calculateTax({ annualRevenue: REVENUE_THRESHOLD, businessType: 'trading' })
    expect(result.isExempt).toBe(false)
    expect(result.totalTax).toBeGreaterThan(0)
  })
})

// ---------------------------------------------------------------------------
// Trading (phân phối, cung cấp hàng hóa): VAT 1%, PIT 0.5%
// ---------------------------------------------------------------------------
describe('Trading businesses — VAT 1%, PIT 0.5%', () => {
  it('exposes correct rates', () => {
    expect(TAX_RATES.trading.vatRate).toBe(0.01)
    expect(TAX_RATES.trading.pitRate).toBe(0.005)
  })

  it('calculates tax for revenue of 100,000,000 VND (at threshold)', () => {
    const result = calculateTax({ annualRevenue: 100_000_000, businessType: 'trading' })
    expect(result.isExempt).toBe(false)
    expect(result.vatAmount).toBe(1_000_000)   // 100M × 1%
    expect(result.pitAmount).toBe(500_000)     // 100M × 0.5%
    expect(result.totalTax).toBe(1_500_000)    // combined 1.5%
  })

  it('calculates tax for revenue of 200,000,000 VND', () => {
    const result = calculateTax({ annualRevenue: 200_000_000, businessType: 'trading' })
    expect(result.vatAmount).toBe(2_000_000)
    expect(result.pitAmount).toBe(1_000_000)
    expect(result.totalTax).toBe(3_000_000)
  })

  it('calculates tax for revenue of 500,000,000 VND (medium business)', () => {
    const result = calculateTax({ annualRevenue: 500_000_000, businessType: 'trading' })
    expect(result.vatAmount).toBe(5_000_000)
    expect(result.pitAmount).toBe(2_500_000)
    expect(result.totalTax).toBe(7_500_000)
  })
})

// ---------------------------------------------------------------------------
// Services (dịch vụ / construction without materials): VAT 5%, PIT 2%
// ---------------------------------------------------------------------------
describe('Service businesses — VAT 5%, PIT 2%', () => {
  it('exposes correct rates', () => {
    expect(TAX_RATES.services.vatRate).toBe(0.05)
    expect(TAX_RATES.services.pitRate).toBe(0.02)
  })

  it('calculates tax for revenue of 100,000,000 VND', () => {
    const result = calculateTax({ annualRevenue: 100_000_000, businessType: 'services' })
    expect(result.vatAmount).toBe(5_000_000)   // 100M × 5%
    expect(result.pitAmount).toBe(2_000_000)   // 100M × 2%
    expect(result.totalTax).toBe(7_000_000)    // combined 7%
  })

  it('calculates tax for revenue of 300,000,000 VND', () => {
    const result = calculateTax({ annualRevenue: 300_000_000, businessType: 'services' })
    expect(result.vatAmount).toBe(15_000_000)
    expect(result.pitAmount).toBe(6_000_000)
    expect(result.totalTax).toBe(21_000_000)
  })

  it('has a higher combined rate than trading (7% vs 1.5%)', () => {
    const revenue = 200_000_000
    const serviceResult = calculateTax({ annualRevenue: revenue, businessType: 'services' })
    const tradingResult = calculateTax({ annualRevenue: revenue, businessType: 'trading' })
    expect(serviceResult.totalTax).toBeGreaterThan(tradingResult.totalTax)
  })
})

// ---------------------------------------------------------------------------
// Construction (production/transport/mixed): VAT 3%, PIT 1.5%
// ---------------------------------------------------------------------------
describe('Construction businesses — VAT 3%, PIT 1.5%', () => {
  it('exposes correct rates', () => {
    expect(TAX_RATES.construction.vatRate).toBe(0.03)
    expect(TAX_RATES.construction.pitRate).toBe(0.015)
  })

  it('calculates tax for revenue of 100,000,000 VND', () => {
    const result = calculateTax({ annualRevenue: 100_000_000, businessType: 'construction' })
    expect(result.vatAmount).toBe(3_000_000)   // 100M × 3%
    expect(result.pitAmount).toBe(1_500_000)   // 100M × 1.5%
    expect(result.totalTax).toBe(4_500_000)    // combined 4.5%
  })

  it('calculates tax for revenue of 1,000,000,000 VND (large contractor)', () => {
    const result = calculateTax({ annualRevenue: 1_000_000_000, businessType: 'construction' })
    expect(result.vatAmount).toBe(30_000_000)
    expect(result.pitAmount).toBe(15_000_000)
    expect(result.totalTax).toBe(45_000_000)
  })
})

// ---------------------------------------------------------------------------
// Other / unclassified activities: VAT 2%, PIT 1%
// ---------------------------------------------------------------------------
describe('Other businesses — VAT 2%, PIT 1%', () => {
  it('exposes correct rates', () => {
    expect(TAX_RATES.other.vatRate).toBe(0.02)
    expect(TAX_RATES.other.pitRate).toBe(0.01)
  })

  it('calculates tax for revenue of 150,000,000 VND', () => {
    const result = calculateTax({ annualRevenue: 150_000_000, businessType: 'other' })
    expect(result.vatAmount).toBe(3_000_000)   // 150M × 2%
    expect(result.pitAmount).toBe(1_500_000)   // 150M × 1%
    expect(result.totalTax).toBe(4_500_000)    // combined 3%
  })
})

// ---------------------------------------------------------------------------
// Result structure
// ---------------------------------------------------------------------------
describe('Result structure', () => {
  it('always returns vatRate and pitRate in the result', () => {
    const result = calculateTax({ annualRevenue: 200_000_000, businessType: 'trading' })
    expect(result.vatRate).toBe(TAX_RATES.trading.vatRate)
    expect(result.pitRate).toBe(TAX_RATES.trading.pitRate)
  })

  it('returns vatRate and pitRate even for exempt businesses', () => {
    const result = calculateTax({ annualRevenue: 50_000_000, businessType: 'services' })
    expect(result.vatRate).toBe(TAX_RATES.services.vatRate)
    expect(result.pitRate).toBe(TAX_RATES.services.pitRate)
    expect(result.isExempt).toBe(true)
  })

  it('totalTax equals vatAmount + pitAmount', () => {
    const inputs: TaxCalculationInput[] = [
      { annualRevenue: 120_000_000, businessType: 'trading' },
      { annualRevenue: 250_000_000, businessType: 'services' },
      { annualRevenue: 400_000_000, businessType: 'construction' },
      { annualRevenue: 180_000_000, businessType: 'other' },
    ]
    for (const input of inputs) {
      const result = calculateTax(input)
      expect(result.totalTax).toBe(result.vatAmount + result.pitAmount)
    }
  })
})

// ---------------------------------------------------------------------------
// Input validation
// ---------------------------------------------------------------------------
describe('Input validation', () => {
  it('throws for negative revenue', () => {
    expect(() => calculateTax({ annualRevenue: -1, businessType: 'trading' })).toThrow(
      /non-negative/i,
    )
  })

  it('throws for unknown businessType', () => {
    expect(() =>
      calculateTax({ annualRevenue: 200_000_000, businessType: 'unknown' as never }),
    ).toThrow(/unknown businesstype/i)
  })
})

// ---------------------------------------------------------------------------
// Circular 88 compliance reference scenarios
// (Real-world figures used in GDT guidance documents)
// ---------------------------------------------------------------------------
describe('Circular 88 compliance reference scenarios', () => {
  /**
   * Example A: Small grocery (tạp hóa) — trading
   * Revenue: 150,000,000 VND/year
   * Expected: VAT = 1,500,000 VND; PIT = 750,000 VND; Total = 2,250,000 VND
   */
  it('Example A — small grocery (trading, 150M VND)', () => {
    const result = calculateTax({ annualRevenue: 150_000_000, businessType: 'trading' })
    expect(result.vatAmount).toBe(1_500_000)
    expect(result.pitAmount).toBe(750_000)
    expect(result.totalTax).toBe(2_250_000)
    expect(result.isExempt).toBe(false)
  })

  /**
   * Example B: Hair salon (tiệm cắt tóc) — services
   * Revenue: 120,000,000 VND/year
   * Expected: VAT = 6,000,000 VND; PIT = 2,400,000 VND; Total = 8,400,000 VND
   */
  it('Example B — hair salon (services, 120M VND)', () => {
    const result = calculateTax({ annualRevenue: 120_000_000, businessType: 'services' })
    expect(result.vatAmount).toBe(6_000_000)
    expect(result.pitAmount).toBe(2_400_000)
    expect(result.totalTax).toBe(8_400_000)
    expect(result.isExempt).toBe(false)
  })

  /**
   * Example C: Small repair shop (sửa chữa nhỏ) — below threshold
   * Revenue: 80,000,000 VND/year → fully exempt
   */
  it('Example C — small repair shop (services, 80M VND) — exempt', () => {
    const result = calculateTax({ annualRevenue: 80_000_000, businessType: 'services' })
    expect(result.isExempt).toBe(true)
    expect(result.totalTax).toBe(0)
  })

  /**
   * Example D: Small construction contractor (nhà thầu nhỏ)
   * Revenue: 250,000,000 VND/year
   * Expected: VAT = 7,500,000 VND; PIT = 3,750,000 VND; Total = 11,250,000 VND
   */
  it('Example D — small construction contractor (construction, 250M VND)', () => {
    const result = calculateTax({ annualRevenue: 250_000_000, businessType: 'construction' })
    expect(result.vatAmount).toBe(7_500_000)
    expect(result.pitAmount).toBe(3_750_000)
    expect(result.totalTax).toBe(11_250_000)
    expect(result.isExempt).toBe(false)
  })
})
