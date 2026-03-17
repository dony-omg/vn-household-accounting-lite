/**
 * Techcombank (TCB) CSV Adapter
 *
 * Techcombank export format:
 * Date,Description,Amount,Balance
 * 2026-03-10,IBFT/12345/Mo ta giao dich,+1000000.00,5000000.00
 *
 * Amount: prefixed with + (credit) or - (debit)
 * Date: YYYY-MM-DD
 */

import type { BankAdapter, ParsedBankTransaction } from '../BankAdapter';
import { parseCsv, parseVndAmount, parseDate } from '../csv.utils';

export class TcbAdapter implements BankAdapter {
  readonly bankId = 'TCB' as const;
  readonly displayName = 'Techcombank';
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
      if (joined.includes('date') || joined.includes('ngày') || joined.includes('description')) {
        dataStart = i + 1;
        break;
      }
    }

    const results: ParsedBankTransaction[] = [];

    for (let i = dataStart; i < rows.length; i++) {
      const row = rows[i]!;
      if (row.length < 3) continue;

      // TCB format: Date | Description | Amount | Balance
      // May also have: Date | Ref | Description | Amount | Balance
      let dateStr: string, ref: string | undefined, desc: string, amountStr: string, balanceStr: string;

      if (row.length >= 5) {
        // 5-column format with ref
        dateStr = row[0] ?? '';
        ref = row[1] ?? '';
        desc = row[2] ?? '';
        amountStr = row[3] ?? '';
        balanceStr = row[4] ?? '';
      } else {
        dateStr = row[0] ?? '';
        desc = row[1] ?? '';
        amountStr = row[2] ?? '';
        balanceStr = row[3] ?? '';
      }

      try {
        results.push({
          bankRef: ref || undefined,
          date: parseDate(dateStr),
          description: desc,
          amount: parseVndAmount(amountStr),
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
