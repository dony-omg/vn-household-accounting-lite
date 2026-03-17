/**
 * Tax Calculation Service — VN Household Accounting Lite
 *
 * Implements flat-rate tax calculation for Vietnamese individual household
 * businesses (hộ kinh doanh cá thể) per:
 *   - Circular 40/2021/TT-BTC (core household business tax rules)
 *   - Circular 88/2021/TT-BTC (amendments and supplementary provisions)
 *
 * Tax method: Flat-rate (thuế khoán) — rates applied to declared revenue.
 * Revenue threshold: Businesses with annual revenue < 100,000,000 VND
 *   are fully exempt from both VAT and PIT.
 */

export type BusinessType = 'trading' | 'services' | 'construction' | 'other'

export interface TaxCalculationInput {
  /** Annual declared revenue in VND */
  annualRevenue: number
  /** Category of household business activity */
  businessType: BusinessType
}

export interface TaxRates {
  vatRate: number
  pitRate: number
}

export interface TaxCalculationResult {
  vatRate: number
  pitRate: number
  vatAmount: number
  pitAmount: number
  totalTax: number
  /** true when annualRevenue < REVENUE_THRESHOLD (below-threshold exemption) */
  isExempt: boolean
}

/** Annual revenue threshold below which no tax is due (VND) */
export const REVENUE_THRESHOLD = 100_000_000

/**
 * Flat-rate VAT and PIT rates by business type.
 * Source: Circular 40/2021/TT-BTC, Annex I; Circular 88/2021/TT-BTC.
 *
 * trading    — distribution / supply of goods (phân phối, cung cấp hàng hóa)
 * services   — pure services or construction without materials provided
 * construction — production, transport, mixed-material construction
 * other      — activities not elsewhere classified
 */
export const TAX_RATES: Record<BusinessType, TaxRates> = {
  trading: { vatRate: 0.01, pitRate: 0.005 },
  services: { vatRate: 0.05, pitRate: 0.02 },
  construction: { vatRate: 0.03, pitRate: 0.015 },
  other: { vatRate: 0.02, pitRate: 0.01 },
}

/**
 * Calculate VAT and PIT for a Vietnamese household business.
 *
 * @throws {Error} if annualRevenue is negative
 * @throws {Error} if businessType is not a recognised value
 */
export function calculateTax(input: TaxCalculationInput): TaxCalculationResult {
  const { annualRevenue, businessType } = input

  if (annualRevenue < 0) {
    throw new Error('annualRevenue must be a non-negative number')
  }

  const rates = TAX_RATES[businessType]
  if (!rates) {
    throw new Error(`Unknown businessType: ${businessType}`)
  }

  if (annualRevenue < REVENUE_THRESHOLD) {
    return {
      vatRate: rates.vatRate,
      pitRate: rates.pitRate,
      vatAmount: 0,
      pitAmount: 0,
      totalTax: 0,
      isExempt: true,
    }
  }

  const vatAmount = Math.round(annualRevenue * rates.vatRate)
  const pitAmount = Math.round(annualRevenue * rates.pitRate)

  return {
    vatRate: rates.vatRate,
    pitRate: rates.pitRate,
    vatAmount,
    pitAmount,
    totalTax: vatAmount + pitAmount,
    isExempt: false,
  }
}
