/**
 * VPBank (VPB) CSV Adapter
 *
 * VPBank export format:
 * Transaction Date,Transaction ID,Description,Debit,Credit,Balance
 * 03/10/2026,VP26069001,CHUYEN KHOAN DEN,,1000000.00,5000000.00
 *
 * Debit = money out (negative), Credit = money in (positive)
 * Date: DD/MM/YYYY
 */

import type { BankAdapter, ParsedBankTransaction } from '../BankAdapter';
import { parseCsv, parseVndAmount, parseDate } from '../csv.utils';

export class VpbAdapter implements BankAdapter {
  readonly bankId = 'VPB' as const;
  readonly displayName = 'VPBank';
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
      if (joined.includes('date') || joined.includes('ngày') || joined.includes('transaction')) {
        dataStart = i + 1;
        break;
      }
    }

    const results: ParsedBankTransaction[] = [];

    for (let i = dataStart; i < rows.length; i++) {
      const row = rows[i]!;
      if (row.length < 4) continue;

      // VPB format: Date | TxnId | Description | Debit | Credit | Balance
      const dateStr = row[0] ?? '';
      const ref = row[1] ?? '';
      const desc = row[2] ?? '';
      const debitStr = row[3] ?? '';
      const creditStr = row[4] ?? '';
      const balanceStr = row[5] ?? '';

      try {
        const debit = debitStr ? parseVndAmount(debitStr) : 0;
        const credit = creditStr ? parseVndAmount(creditStr) : 0;
        // Net amount: credit is positive, debit is negative
        const amount = credit - debit;

        results.push({
          bankRef: ref || undefined,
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
