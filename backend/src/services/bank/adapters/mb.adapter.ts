/**
 * MB Bank (MB) CSV Adapter
 *
 * MB Bank export format:
 * Ngày GD,Số tài khoản,Ghi chú,Số tiền ghi nợ,Số tiền ghi có,Số dư
 * 10-03-2026,0123456789,GD12345,1000000,,4000000
 *
 * Debit column = outflow, Credit column = inflow
 * Date: DD-MM-YYYY
 */

import type { BankAdapter, ParsedBankTransaction } from '../BankAdapter';
import { parseCsv, parseVndAmount, parseDate } from '../csv.utils';

export class MbAdapter implements BankAdapter {
  readonly bankId = 'MB' as const;
  readonly displayName = 'MB Bank';
  readonly supportedFormats: ('csv' | 'ofx')[] = ['csv', 'ofx'];

  parseStatements(content: string, format: 'csv' | 'ofx'): ParsedBankTransaction[] {
    if (format === 'ofx') {
      const { parseOfx } = require('../ofx.parser');
      return parseOfx(content);
    }

    const rows = parseCsv(content);
    if (rows.length < 2) return [];

    // Find header row
    let dataStart = 0;
    for (let i = 0; i < rows.length; i++) {
      const joined = rows[i]!.join(',').toLowerCase();
      if (
        joined.includes('ngày') ||
        joined.includes('ng?y') ||
        joined.includes('date') ||
        joined.includes('ghi chú') ||
        joined.includes('số dư')
      ) {
        dataStart = i + 1;
        break;
      }
    }

    const results: ParsedBankTransaction[] = [];

    for (let i = dataStart; i < rows.length; i++) {
      const row = rows[i]!;
      if (row.length < 4) continue;

      // MB format: Date | AccountNo | Description | Debit | Credit | Balance
      const dateStr = row[0] ?? '';
      const desc = row[2] ?? '';
      const debitStr = row[3] ?? '';
      const creditStr = row[4] ?? '';
      const balanceStr = row[5] ?? '';

      try {
        const debit = debitStr ? parseVndAmount(debitStr) : 0;
        const credit = creditStr ? parseVndAmount(creditStr) : 0;
        const amount = credit - debit;

        results.push({
          date: parseDate(dateStr),
          description: desc,
          amount,
          balance: balanceStr ? parseVndAmount(balanceStr) : undefined,
          rawRow: Object.fromEntries(row.map((v, idx) => [idx.toString(), v])),
        });
      } catch {
        continue;
      }
    }

    return results;
  }
}
