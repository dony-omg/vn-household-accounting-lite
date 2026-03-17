/**
 * Payroll tax rates — Circular 111/2013/TT-BTC
 * All rates in config (not hardcoded) — update here when law changes.
 */

export const PAYROLL_RATES = {
  // Social insurance contributions (employee portion)
  BHXH_RATE: 0.08,     // 8% — social insurance (Bảo hiểm xã hội)
  BHYT_RATE: 0.015,    // 1.5% — health insurance (Bảo hiểm y tế)
  BHTN_RATE: 0.01,     // 1% — unemployment insurance (Bảo hiểm thất nghiệp)

  // Personal income tax — family circumstance deductions (VND/month)
  PERSONAL_DEDUCTION: 11_000_000,    // Giảm trừ bản thân: 11M (updated 2020)
  DEPENDENT_DEDUCTION: 4_400_000,   // Giảm trừ người phụ thuộc: 4.4M/person

  // PIT progressive brackets (annual taxable income → monthly = annual / 12)
  // Per Circular 111/2013/TT-BTC, Article 7
  PIT_BRACKETS: [
    { upTo: 5_000_000, rate: 0.05 },
    { upTo: 10_000_000, rate: 0.10 },
    { upTo: 18_000_000, rate: 0.15 },
    { upTo: 32_000_000, rate: 0.20 },
    { upTo: 52_000_000, rate: 0.25 },
    { upTo: 80_000_000, rate: 0.30 },
    { upTo: Infinity, rate: 0.35 },
  ] as const,
} as const;
