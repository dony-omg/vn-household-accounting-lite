/**
 * Payroll calculator — Epic E
 *
 * Implements Vietnamese payroll computation per Circular 111/2013/TT-BTC:
 *   1. Gross salary (pro-rated if part-month)
 *   2. BHXH (8%) + BHYT (1.5%) + BHTN (1%) employee deductions
 *   3. Taxable income = gross - deductions - personal allowance - dependent allowances
 *   4. PIT = progressive tax on taxable income
 *   5. Net salary = gross - BHXH - BHYT - BHTN - PIT
 *
 * Each component is computed separately to enable unit testing.
 */

import { PAYROLL_RATES } from '../../config/payrollRates';

export interface PayrollInput {
  baseSalary: number;       // Monthly gross salary (VND)
  numDependents: number;    // Number of tax-deductible dependents
  workedDays: number;       // Days actually worked this month
  totalDays: number;        // Total working days in month (default 26)
}

export interface PayrollResult {
  grossSalary: number;
  bhxhEmployee: number;
  bhytEmployee: number;
  bhtnEmployee: number;
  totalSocialInsurance: number;
  personalDeduction: number;
  dependentDeduction: number;
  taxableIncome: number;
  pitAmount: number;
  netSalary: number;
  // Employer contributions (for ledger posting)
  bhxhEmployer: number;
  bhytEmployer: number;
  bhtnEmployer: number;
}

export function calculatePayroll(input: PayrollInput): PayrollResult {
  const { baseSalary, numDependents, workedDays, totalDays } = input;
  const effectiveDays = Math.max(0, Math.min(workedDays, totalDays));
  const totalWorkingDays = Math.max(1, totalDays);

  // 1. Gross salary (pro-rated for part-month)
  const grossSalary = Math.round((baseSalary * effectiveDays) / totalWorkingDays);

  // 2. Employee social insurance deductions (applied to full base salary for BHXH/BHYT/BHTN)
  const bhxhBase = Math.min(baseSalary, 36_000_000); // BHXH capped at 20x minimum wage
  const bhxhEmployee = Math.round(bhxhBase * PAYROLL_RATES.BHXH_RATE);
  const bhytEmployee = Math.round(bhxhBase * PAYROLL_RATES.BHYT_RATE);
  const bhtnEmployee = Math.round(bhxhBase * PAYROLL_RATES.BHTN_RATE);
  const totalSocialInsurance = bhxhEmployee + bhytEmployee + bhtnEmployee;

  // Employer contributions (17% BHXH + 3% BHYT + 1% BHTN = 21%)
  const bhxhEmployer = Math.round(bhxhBase * 0.17);
  const bhytEmployer = Math.round(bhxhBase * 0.03);
  const bhtnEmployer = Math.round(bhxhBase * 0.01);

  // 3. Family circumstance deductions
  const personalDeduction = PAYROLL_RATES.PERSONAL_DEDUCTION;
  const dependentDeduction = numDependents * PAYROLL_RATES.DEPENDENT_DEDUCTION;

  // 4. Taxable income = gross - SI deductions - personal deduction - dependent deductions
  const taxableIncome = Math.max(0, grossSalary - totalSocialInsurance - personalDeduction - dependentDeduction);

  // 5. PIT via progressive brackets
  const pitAmount = computePit(taxableIncome);

  // 6. Net salary
  const netSalary = Math.max(0, grossSalary - bhxhEmployee - bhytEmployee - bhtnEmployee - pitAmount);

  return {
    grossSalary,
    bhxhEmployee,
    bhytEmployee,
    bhtnEmployee,
    totalSocialInsurance,
    personalDeduction,
    dependentDeduction,
    taxableIncome,
    pitAmount,
    netSalary,
    bhxhEmployer,
    bhytEmployer,
    bhtnEmployer,
  };
}

export function computePit(taxableIncome: number): number {
  if (taxableIncome <= 0) return 0;

  let pit = 0;
  let remaining = taxableIncome;
  let prevBracket = 0;

  for (const bracket of PAYROLL_RATES.PIT_BRACKETS) {
    const bracketSize = bracket.upTo === Infinity ? remaining : bracket.upTo - prevBracket;
    const taxableInBracket = Math.min(remaining, bracketSize);
    pit += taxableInBracket * bracket.rate;
    remaining -= taxableInBracket;
    prevBracket = bracket.upTo === Infinity ? prevBracket : bracket.upTo;
    if (remaining <= 0) break;
  }

  return Math.round(pit);
}
