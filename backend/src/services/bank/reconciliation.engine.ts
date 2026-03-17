/**
 * Auto-reconciliation engine — Epic B
 *
 * Matches raw bank transactions to existing system transactions using
 * a composite fuzzy score based on:
 *   1. Amount match (exact required — 40 pts)
 *   2. Date proximity (within ±3 days — up to 40 pts)
 *   3. Description similarity (keyword overlap — up to 20 pts)
 *
 * A score ≥ 70 is considered a confident match.
 * Target: ≥80% auto-match rate on typical datasets.
 */

import type { PrismaClient } from '@prisma/client';
import type { RawBankTransaction } from '@prisma/client';

export const MATCH_THRESHOLD = 70;
const DATE_WINDOW_DAYS = 3;

interface ExistingTransaction {
  id: string;
  amount: number | { toNumber(): number };
  totalAmount: number | { toNumber(): number };
  date: Date;
  description: string;
}

function toNumber(v: number | { toNumber(): number }): number {
  return typeof v === 'number' ? v : v.toNumber();
}

export function computeMatchScore(
  raw: { amount: number; date: Date; description: string },
  tx: ExistingTransaction,
): number {
  let score = 0;

  // 1. Amount match (40 pts) — compare absolute values since bank uses signed amounts
  const rawAbs = Math.abs(raw.amount);
  const txAmount = toNumber(tx.totalAmount) || toNumber(tx.amount);
  const txAbs = Math.abs(txAmount);
  if (rawAbs > 0 && Math.abs(rawAbs - txAbs) / txAbs < 0.001) {
    score += 40;
  }

  // 2. Date proximity (40 pts)
  const diffMs = Math.abs(raw.date.getTime() - new Date(tx.date).getTime());
  const diffDays = diffMs / (1000 * 60 * 60 * 24);
  if (diffDays === 0) {
    score += 40;
  } else if (diffDays <= 1) {
    score += 30;
  } else if (diffDays <= DATE_WINDOW_DAYS) {
    score += 20 - Math.floor(diffDays) * 5;
  }

  // 3. Description similarity (20 pts) — keyword overlap
  const rawWords = tokenize(raw.description);
  const txWords = tokenize(tx.description);
  if (rawWords.size > 0 && txWords.size > 0) {
    const intersection = [...rawWords].filter((w) => txWords.has(w)).length;
    const union = new Set([...rawWords, ...txWords]).size;
    const jaccard = intersection / union;
    score += Math.round(jaccard * 20);
  }

  return Math.min(100, score);
}

function tokenize(text: string): Set<string> {
  return new Set(
    text
      .toLowerCase()
      .replace(/[^a-z0-9\u00C0-\u024F\u1E00-\u1EFF]/g, ' ')
      .split(/\s+/)
      .filter((w) => w.length >= 3),
  );
}

export async function reconcileImport(
  prisma: PrismaClient,
  importId: string,
  businessProfileId: string,
): Promise<{ matched: number; unmatched: number }> {
  // Load all unmatched raw transactions for this import
  const rawTxns = await (prisma as any).rawBankTransaction.findMany({
    where: { importId, reconciliationStatus: 'UNMATCHED' },
  }) as RawBankTransaction[];

  if (rawTxns.length === 0) return { matched: 0, unmatched: 0 };

  // Load existing transactions in a ±3-day window around the import's date range
  const dates = rawTxns.map((r) => new Date(r.date).getTime());
  const minDate = new Date(Math.min(...dates));
  const maxDate = new Date(Math.max(...dates));
  minDate.setDate(minDate.getDate() - DATE_WINDOW_DAYS);
  maxDate.setDate(maxDate.getDate() + DATE_WINDOW_DAYS);

  const existingTxns = await (prisma as any).transaction.findMany({
    where: {
      businessProfileId,
      date: { gte: minDate, lte: maxDate },
    },
    select: { id: true, amount: true, totalAmount: true, date: true, description: true },
  }) as ExistingTransaction[];

  let matched = 0;
  let unmatched = 0;

  for (const raw of rawTxns) {
    let bestScore = 0;
    let bestTxId: string | null = null;

    const rawData = {
      amount: parseFloat(raw.amount.toString()),
      date: new Date(raw.date),
      description: raw.description,
    };

    for (const tx of existingTxns) {
      const score = computeMatchScore(rawData, tx);
      if (score > bestScore) {
        bestScore = score;
        bestTxId = tx.id;
      }
    }

    if (bestScore >= MATCH_THRESHOLD && bestTxId) {
      await (prisma as any).rawBankTransaction.update({
        where: { id: raw.id },
        data: {
          reconciliationStatus: 'MATCHED',
          matchedTransactionId: bestTxId,
          matchScore: bestScore,
        },
      });
      matched++;
    } else {
      unmatched++;
    }
  }

  return { matched, unmatched };
}

export type { RawBankTransaction };
