/**
 * Vietcombank (VCB) CSV Adapter
 *
 * VCB internet banking export format:
 * STT,Ngày GD,Số CT,Mô tả,Số tiền,Số dư
 * 1,10/03/2026,FT26069123456,Chuyen tien den...,+1000000,5000000
 *
 * Amount column: prefixed with + or -, no decimal for VND
 * Date: DD/MM/YYYY
 */

import type { BankAdapter, ParsedBankTransaction } from '../BankAdapter';
import { parseCsv, parseVndAmount, parseDate } from '../csv.utils';

export class VcbAdapter implements BankAdapter {
  readonly bankId = 'VCB' as const;
  readonly displayName = 'Vietcombank';
  readonly supportedFormats: ('csv' | 'ofx')[] = ['csv', 'ofx'];

  parseStatements(content: string, format: 'csv' | 'ofx'): ParsedBankTransaction[] {
    if (format === 'ofx') return parseOfxStatements(content);

    const rows = parseCsv(content);
    if (rows.length < 2) return [];

    // Find header row (skip rows until we find STT/Ngày/Date header)
    let dataStart = 0;
    for (let i = 0; i < rows.length; i++) {
      const row = rows[i]!;
      const joined = row.join(',').toLowerCase();
      if (joined.includes('ngày') || joined.includes('date') || joined.includes('ng?y')) {
        dataStart = i + 1;
        break;
      }
    }

    const results: ParsedBankTransaction[] = [];

    for (let i = dataStart; i < rows.length; i++) {
      const row = rows[i]!;
      if (row.length < 5) continue;

      // VCB format: STT | Ngày GD | Số CT | Mô tả | Số tiền | Số dư
      const dateStr = row[1] ?? '';
      const ref = row[2] ?? '';
      const desc = row[3] ?? '';
      const amountStr = row[4] ?? '';
      const balanceStr = row[5] ?? '';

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
        // Skip malformed rows
        continue;
      }
    }

    return results;
  }
}

function parseOfxStatements(content: string): ParsedBankTransaction[] {
  // Delegate to shared OFX parser
  const { parseOfx } = require('../ofx.parser');
  return parseOfx(content);
}
