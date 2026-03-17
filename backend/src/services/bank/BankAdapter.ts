/**
 * BankAdapter — Epic B
 *
 * Each bank is a plugin implementing this interface.
 * Zero coupling between adapters.
 */

export interface ParsedBankTransaction {
  /** Bank's own reference/transaction ID (may be undefined for some formats) */
  bankRef?: string;
  /** Transaction date */
  date: Date;
  /** Human-readable description from bank */
  description: string;
  /**
   * Amount in VND.
   * Positive = money credited to account (income/inflow).
   * Negative = money debited from account (expense/outflow).
   */
  amount: number;
  /** Running account balance after this transaction, if available */
  balance?: number;
  /** Original raw row for audit trail */
  rawRow: Record<string, string>;
}

export interface ImportStatements {
  /**
   * Parse raw file content (CSV or OFX text) into normalised transactions.
   * Throws on fatal parse error; returns partial results for row-level errors.
   */
  parseStatements(content: string, format: 'csv' | 'ofx'): ParsedBankTransaction[];
}

export interface BankAdapter extends ImportStatements {
  readonly bankId: 'VCB' | 'VPB' | 'MB' | 'TCB';
  readonly displayName: string;
  readonly supportedFormats: ('csv' | 'ofx')[];
}
