/**
 * Tax Deadline Calendar — Epic H
 *
 * Auto-populates filing deadlines based on Vietnamese fiscal calendar:
 *   - Monthly VAT (thuế GTGT): due on the 20th of the following month
 *   - Quarterly PIT (thuế TNCN khoán): due on the 30th day following end of quarter
 *   - Annual finalization: due April 30 of the following year
 *
 * Reference: Circular 88/2021/TT-BTC, Circular 40/2021/TT-BTC
 */

import type { TaxPeriodType } from '@prisma/client';

export interface TaxDeadline {
  type: TaxPeriodType | 'ANNUAL_FINALIZATION';
  label: string;
  dueDate: Date;
  daysUntilDue: number;
  period: string; // Human-readable period label
}

/**
 * Compute the next N tax filing deadlines from a reference date.
 * Returns deadlines sorted by due date ascending.
 */
export function computeTaxDeadlines(
  taxRegime: 'MONTHLY' | 'QUARTERLY' | 'ANNUAL',
  count = 6,
  referenceDate = new Date(),
): TaxDeadline[] {
  const deadlines: TaxDeadline[] = [];
  const now = referenceDate;

  if (taxRegime === 'MONTHLY') {
    // Monthly VAT deadlines: 20th of each following month
    for (let offset = 0; deadlines.length < count; offset++) {
      const periodDate = new Date(now.getFullYear(), now.getMonth() + offset, 1);
      const dueDate = new Date(periodDate.getFullYear(), periodDate.getMonth() + 1, 20);

      if (dueDate < now) continue;

      const monthName = periodDate.toLocaleString('vi-VN', { month: 'long', year: 'numeric' });
      deadlines.push({
        type: 'MONTHLY',
        label: `Khai thuế GTGT tháng ${monthName}`,
        dueDate,
        daysUntilDue: Math.ceil((dueDate.getTime() - now.getTime()) / (1000 * 60 * 60 * 24)),
        period: monthName,
      });

      if (deadlines.length >= count) break;
    }
  }

  if (taxRegime === 'QUARTERLY') {
    // Quarterly PIT deadlines: 30 days after end of quarter
    for (let q = 1; q <= 8; q++) {
      const quarterEndMonth = q * 3; // 3, 6, 9, 12, 15, 18, ...
      const year = now.getFullYear() + Math.floor((quarterEndMonth - 1) / 12);
      const month = ((quarterEndMonth - 1) % 12) + 1;
      const quarterEnd = new Date(year, month - 1, lastDayOfMonth(year, month - 1));
      const dueDate = new Date(quarterEnd);
      dueDate.setDate(dueDate.getDate() + 30);

      if (dueDate < now) continue;

      const quarterLabel = `Q${((month - 1) / 3 + 1).toFixed(0)} ${year}`;
      deadlines.push({
        type: 'QUARTERLY',
        label: `Khai thuế TNCN khoán ${quarterLabel}`,
        dueDate,
        daysUntilDue: Math.ceil((dueDate.getTime() - now.getTime()) / (1000 * 60 * 60 * 24)),
        period: quarterLabel,
      });
    }
  }

  // Annual finalization: April 30 of following year
  const annualDue = new Date(now.getFullYear() + 1, 3, 30); // April 30
  if (annualDue >= now) {
    deadlines.push({
      type: 'ANNUAL_FINALIZATION',
      label: `Quyết toán thuế năm ${now.getFullYear()}`,
      dueDate: annualDue,
      daysUntilDue: Math.ceil((annualDue.getTime() - now.getTime()) / (1000 * 60 * 60 * 24)),
      period: `${now.getFullYear()}`,
    });
  }

  return deadlines.sort((a, b) => a.dueDate.getTime() - b.dueDate.getTime()).slice(0, count);
}

function lastDayOfMonth(year: number, month: number): number {
  return new Date(year, month + 1, 0).getDate();
}
