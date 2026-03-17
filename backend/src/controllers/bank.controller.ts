/**
 * Bank Import & Reconciliation Controller — Epic B
 *
 * POST /banks/:bankId/import
 *   Body: multipart/form-data with `file` field (CSV or OFX)
 *   OR   application/json with { content: string, format: 'csv'|'ofx', filename: string }
 *
 * GET  /reconciliation/unmatched
 *   Query: businessProfileId (required), importId?, page?, limit?
 *
 * PATCH /reconciliation/:rawTxnId
 *   Body: { status: 'MATCHED'|'IGNORED', matchedTransactionId?: string }
 */

import { Request, Response, NextFunction } from 'express';
import prisma from '../config/database';
import { getBankAdapter } from '../services/bank/adapters/index';
import { reconcileImport } from '../services/bank/reconciliation.engine';
import { eventBus, BANK_IMPORT_READY } from '../services/bank/eventBus';
import type { AppError } from '../middleware/errorHandler';

// ---------------------------------------------------------------------------
// POST /banks/:bankId/import
// ---------------------------------------------------------------------------
export async function importBankStatements(
  req: Request,
  res: Response,
  next: NextFunction,
): Promise<void> {
  try {
    const { bankId } = req.params as { bankId: string };
    const {
      businessProfileId,
      content,
      format = 'csv',
      filename = 'import.csv',
    } = req.body as {
      businessProfileId?: string;
      content?: string;
      format?: 'csv' | 'ofx';
      filename?: string;
    };

    if (!businessProfileId) {
      const err: AppError = new Error('businessProfileId is required');
      err.statusCode = 400;
      return next(err);
    }
    if (!content) {
      const err: AppError = new Error('content is required');
      err.statusCode = 400;
      return next(err);
    }
    if (!['csv', 'ofx'].includes(format)) {
      const err: AppError = new Error('format must be "csv" or "ofx"');
      err.statusCode = 400;
      return next(err);
    }

    // Validate business exists
    const business = await prisma.businessProfile.findUnique({
      where: { id: businessProfileId },
      select: { id: true },
    });
    if (!business) {
      const err: AppError = new Error('Business not found');
      err.statusCode = 404;
      return next(err);
    }

    // Get adapter and parse
    let adapter;
    try {
      adapter = getBankAdapter(bankId);
    } catch {
      const err: AppError = new Error(`Unsupported bank: "${bankId}"`);
      err.statusCode = 400;
      return next(err);
    }

    let parsed;
    try {
      parsed = adapter.parseStatements(content, format);
    } catch (parseErr) {
      const err: AppError = new Error(
        `Failed to parse file: ${parseErr instanceof Error ? parseErr.message : 'unknown error'}`,
      );
      err.statusCode = 422;
      return next(err);
    }

    if (parsed.length === 0) {
      res.status(200).json({ message: 'No transactions found in file', importId: null, count: 0 });
      return;
    }

    // Create import record + raw transactions in a transaction
    const bankImport = await (prisma as any).$transaction(async (tx: typeof prisma) => {
      const imp = await (tx as any).bankImport.create({
        data: {
          businessProfileId,
          bankId: bankId.toUpperCase(),
          filename,
          fileFormat: format,
          status: 'PENDING',
          totalRows: parsed.length,
        },
      });

      await (tx as any).rawBankTransaction.createMany({
        data: parsed.map((p) => ({
          importId: imp.id,
          businessProfileId,
          bankId: bankId.toUpperCase(),
          bankRef: p.bankRef ?? null,
          date: p.date,
          description: p.description,
          amount: p.amount,
          balance: p.balance ?? null,
          rawRow: p.rawRow,
          reconciliationStatus: 'UNMATCHED',
        })),
      });

      return imp;
    });

    // Trigger async reconciliation via event bus
    eventBus.publish(BANK_IMPORT_READY, {
      importId: bankImport.id,
      businessProfileId,
    });

    // Run reconciliation synchronously in same request for simplicity
    // (async via event bus in production with Redis)
    const { matched, unmatched } = await reconcileImport(
      prisma as any,
      bankImport.id,
      businessProfileId,
    );

    await (prisma as any).bankImport.update({
      where: { id: bankImport.id },
      data: {
        status: 'DONE',
        matchedRows: matched,
        unmatchedRows: unmatched,
        completedAt: new Date(),
      },
    });

    res.status(201).json({
      importId: bankImport.id,
      bankId,
      totalRows: parsed.length,
      matchedRows: matched,
      unmatchedRows: unmatched,
      matchRate: parsed.length > 0 ? Math.round((matched / parsed.length) * 100) : 0,
    });
  } catch (err) {
    next(err);
  }
}

// ---------------------------------------------------------------------------
// GET /reconciliation/unmatched
// ---------------------------------------------------------------------------
export async function listUnmatched(
  req: Request,
  res: Response,
  next: NextFunction,
): Promise<void> {
  try {
    const { businessProfileId, importId, page = '1', limit = '50' } = req.query as {
      businessProfileId?: string;
      importId?: string;
      page?: string;
      limit?: string;
    };

    if (!businessProfileId) {
      const err: AppError = new Error('businessProfileId query param is required');
      err.statusCode = 400;
      return next(err);
    }

    const pageNum = Math.max(1, parseInt(page, 10));
    const limitNum = Math.min(200, Math.max(1, parseInt(limit, 10)));

    const where: Record<string, unknown> = {
      businessProfileId,
      reconciliationStatus: 'UNMATCHED',
      ...(importId && { importId }),
    };

    const [rows, total] = await Promise.all([
      (prisma as any).rawBankTransaction.findMany({
        where,
        orderBy: { date: 'desc' },
        skip: (pageNum - 1) * limitNum,
        take: limitNum,
      }),
      (prisma as any).rawBankTransaction.count({ where }),
    ]);

    res.json({
      data: rows,
      pagination: {
        page: pageNum,
        limit: limitNum,
        total,
        totalPages: Math.ceil(total / limitNum),
      },
    });
  } catch (err) {
    next(err);
  }
}

// ---------------------------------------------------------------------------
// PATCH /reconciliation/:rawTxnId
// ---------------------------------------------------------------------------
export async function updateReconciliation(
  req: Request,
  res: Response,
  next: NextFunction,
): Promise<void> {
  try {
    const { rawTxnId } = req.params as { rawTxnId: string };
    const { status, matchedTransactionId } = req.body as {
      status?: 'MATCHED' | 'IGNORED';
      matchedTransactionId?: string;
    };

    if (!status || !['MATCHED', 'IGNORED'].includes(status)) {
      const err: AppError = new Error('status must be "MATCHED" or "IGNORED"');
      err.statusCode = 400;
      return next(err);
    }
    if (status === 'MATCHED' && !matchedTransactionId) {
      const err: AppError = new Error('matchedTransactionId is required when status is MATCHED');
      err.statusCode = 400;
      return next(err);
    }

    const existing = await (prisma as any).rawBankTransaction.findUnique({
      where: { id: rawTxnId },
    });
    if (!existing) {
      const err: AppError = new Error('Raw transaction not found');
      err.statusCode = 404;
      return next(err);
    }

    const updated = await (prisma as any).rawBankTransaction.update({
      where: { id: rawTxnId },
      data: {
        reconciliationStatus: status,
        matchedTransactionId: status === 'MATCHED' ? matchedTransactionId : null,
        matchScore: status === 'MATCHED' ? 100 : null,
      },
    });

    res.json(updated);
  } catch (err) {
    next(err);
  }
}

// ---------------------------------------------------------------------------
// GET /banks  — list supported banks
// ---------------------------------------------------------------------------
export async function listSupportedBanks(
  _req: Request,
  res: Response,
  next: NextFunction,
): Promise<void> {
  try {
    const { supportedBanks } = await import('../services/bank/adapters/index');
    res.json(supportedBanks);
  } catch (err) {
    next(err);
  }
}
