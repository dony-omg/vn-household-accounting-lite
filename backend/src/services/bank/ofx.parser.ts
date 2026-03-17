/**
 * OFX (Open Financial Exchange) parser.
 *
 * OFX 1.x is SGML-like (tag-based, no closing tags for leaf values).
 * OFX 2.x is XML-based.
 * This parser handles both.
 *
 * Relevant OFX elements extracted:
 *   STMTTRN / INVBANKTRAN block:
 *     TRNTYPE  — CREDIT | DEBIT | INT | FEE | ...
 *     DTPOSTED — YYYYMMDD or YYYYMMDDHHMMSS
 *     TRNAMT   — signed amount (negative = debit)
 *     FITID    — financial institution transaction ID
 *     NAME     — payee name
 *     MEMO     — transaction memo/description
 *   LEDGERBAL / AVAILBAL — final balance (optional)
 */

import type { ParsedBankTransaction } from './BankAdapter';

function extractTag(content: string, tag: string): string | undefined {
  // XML-style: <TAG>value</TAG>
  const xmlMatch = content.match(new RegExp(`<${tag}>([^<]*)</${tag}>`, 'i'));
  if (xmlMatch) return xmlMatch[1]!.trim();

  // SGML-style: <TAG>value (no closing tag)
  const sgmlMatch = content.match(new RegExp(`<${tag}>([^<\r\n]*)`, 'i'));
  if (sgmlMatch) return sgmlMatch[1]!.trim();

  return undefined;
}

function parseOfxDate(raw: string): Date {
  // YYYYMMDD or YYYYMMDDHHMMSS or YYYYMMDDHHMMSS.SSS[+offset]
  const cleaned = raw.replace(/\[.*\]/, '').trim();
  const year = parseInt(cleaned.substring(0, 4), 10);
  const month = parseInt(cleaned.substring(4, 6), 10) - 1;
  const day = parseInt(cleaned.substring(6, 8), 10);
  if (isNaN(year) || isNaN(month) || isNaN(day)) {
    throw new Error(`Cannot parse OFX date: "${raw}"`);
  }
  return new Date(year, month, day);
}

export function parseOfx(content: string): ParsedBankTransaction[] {
  const results: ParsedBankTransaction[] = [];

  // Split into STMTTRN blocks (works for both OFX 1.x and 2.x)
  const blockRegex = /<STMTTRN>([\s\S]*?)<\/STMTTRN>|<STMTTRN>([\s\S]*?)(?=<STMTTRN>|<\/BANKTRANLIST>|$)/gi;
  let match: RegExpExecArray | null;

  while ((match = blockRegex.exec(content)) !== null) {
    const block = (match[1] ?? match[2] ?? '').trim();
    if (!block) continue;

    try {
      const dtPosted = extractTag(block, 'DTPOSTED');
      const trnAmt = extractTag(block, 'TRNAMT');
      const fitId = extractTag(block, 'FITID');
      const name = extractTag(block, 'NAME');
      const memo = extractTag(block, 'MEMO');

      if (!dtPosted || !trnAmt) continue;

      const description = [name, memo].filter(Boolean).join(' — ') || 'OFX transaction';
      const amount = parseFloat(trnAmt.replace(',', '.'));

      results.push({
        bankRef: fitId || undefined,
        date: parseOfxDate(dtPosted),
        description,
        amount: isNaN(amount) ? 0 : amount,
        rawRow: { DTPOSTED: dtPosted, TRNAMT: trnAmt, FITID: fitId ?? '', NAME: name ?? '', MEMO: memo ?? '' },
      });
    } catch {
      continue;
    }
  }

  return results;
}
