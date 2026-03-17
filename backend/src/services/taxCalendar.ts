/**
 * Tax calendar utilities for Vietnamese quarterly tax deadlines.
 *
 * Quarterly deadline: 30th of month following quarter end
 *   Q1 (Jan–Mar) → due Apr 30
 *   Q2 (Apr–Jun) → due Jul 30
 *   Q3 (Jul–Sep) → due Oct 30
 *   Q4 (Oct–Dec) → due Jan 30 (next year)
 *
 * Per Circular 88/2021/TT-BTC Article 44.
 */

export interface TaxDeadline {
  quarter: number;
  year: number;
  periodStart: string;
  periodEnd: string;
  dueDate: string;
  daysUntilDue: number;
  isOverdue: boolean;
}

export function getNextTaxDeadlines(count = 3, referenceDate = new Date()): TaxDeadline[] {
  const deadlines: TaxDeadline[] = [];
  const now = referenceDate;

  // Quarter definitions (0-indexed months)
  const quarters = [
    { startMonth: 0, endMonth: 2 },  // Q1: Jan–Mar, due Apr 30
    { startMonth: 3, endMonth: 5 },  // Q2: Apr–Jun, due Jul 30
    { startMonth: 6, endMonth: 8 },  // Q3: Jul–Sep, due Oct 30
    { startMonth: 9, endMonth: 11 }, // Q4: Oct–Dec, due Jan 30
  ];

  let year = now.getFullYear();
  let quarter = Math.floor(now.getMonth() / 3) + 1; // 1-4

  let iterations = 0;
  while (deadlines.length < count && iterations < 20) {
    iterations++;

    const { startMonth, endMonth } = quarters[quarter - 1];

    // Due date: 30th of month after quarter end
    const dueYear = quarter === 4 ? year + 1 : year;
    const dueMonth = quarter === 4 ? 0 : endMonth + 1;
    const dueDate = new Date(Date.UTC(dueYear, dueMonth, 30));

    if (dueDate >= now) {
      const periodStart = new Date(Date.UTC(year, startMonth, 1));
      const periodEnd = new Date(Date.UTC(year, endMonth + 1, 0)); // last day of endMonth
      const msPerDay = 1000 * 60 * 60 * 24;
      const daysUntilDue = Math.ceil((dueDate.getTime() - now.getTime()) / msPerDay);

      deadlines.push({
        quarter,
        year,
        periodStart: periodStart.toISOString().split('T')[0],
        periodEnd: periodEnd.toISOString().split('T')[0],
        dueDate: dueDate.toISOString().split('T')[0],
        daysUntilDue,
        isOverdue: false,
      });
    }

    quarter++;
    if (quarter > 4) {
      quarter = 1;
      year++;
    }
  }

  return deadlines;
}
