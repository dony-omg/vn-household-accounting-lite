import { Request, Response, NextFunction } from 'express';
import { VatInvoiceType } from '@prisma/client';
import prisma from '../config/database';
import { AppError } from '../middleware/errorHandler';
import { getNextTaxDeadlines } from '../services/taxCalendar';

/** VAT rates permitted per Decree 15/2022/ND-CP */
const ALLOWED_VAT_RATES = [0, 5, 10];

function validateVatRate(vatRate: number, next: NextFunction): boolean {
  if (!ALLOWED_VAT_RATES.includes(vatRate)) {
    const err: AppError = new Error(`Invalid VAT rate ${vatRate}%. Allowed values: 0%, 5%, 10% (per Decree 15/2022/ND-CP)`);
    err.statusCode = 400;
    next(err);
    return false;
  }
  return true;
}

// ---------------------------------------------------------------------------
// List VAT invoices
// ---------------------------------------------------------------------------

export async function listVatInvoices(req: Request, res: Response, next: NextFunction): Promise<void> {
  try {
    const { businessId } = req.params as { businessId: string };
    const { type, taxPeriodId, dateFrom, dateTo } = req.query as {
      type?: string;
      taxPeriodId?: string;
      dateFrom?: string;
      dateTo?: string;
    };

    const invoices = await prisma.vatInvoice.findMany({
      where: {
        businessProfileId: businessId,
        ...(type && { type: type as VatInvoiceType }),
        ...(taxPeriodId && { taxPeriodId }),
        ...((dateFrom || dateTo) && {
          date: {
            ...(dateFrom && { gte: new Date(dateFrom) }),
            ...(dateTo && { lte: new Date(dateTo) }),
          },
        }),
      },
      orderBy: { date: 'desc' },
    });

    const totalVatIn = invoices
      .filter((i) => i.type === 'INCOMING')
      .reduce((s, i) => s + Number(i.vatAmount), 0);
    const totalVatOut = invoices
      .filter((i) => i.type === 'OUTGOING')
      .reduce((s, i) => s + Number(i.vatAmount), 0);

    res.json({
      data: invoices,
      summary: {
        count: invoices.length,
        totalInputVat: totalVatIn,
        totalOutputVat: totalVatOut,
        netVatPayable: totalVatOut - totalVatIn,
      },
    });
  } catch (err) {
    next(err);
  }
}

// ---------------------------------------------------------------------------
// Get single invoice
// ---------------------------------------------------------------------------

export async function getVatInvoice(req: Request, res: Response, next: NextFunction): Promise<void> {
  try {
    const { businessId, invoiceId } = req.params as { businessId: string; invoiceId: string };

    const invoice = await prisma.vatInvoice.findFirst({
      where: { id: invoiceId, businessProfileId: businessId },
    });
    if (!invoice) {
      const err: AppError = new Error('VAT invoice not found');
      err.statusCode = 404;
      return next(err);
    }
    res.json({ data: invoice });
  } catch (err) {
    next(err);
  }
}

// ---------------------------------------------------------------------------
// Create VAT invoice
// ---------------------------------------------------------------------------

export async function createVatInvoice(req: Request, res: Response, next: NextFunction): Promise<void> {
  try {
    const { businessId } = req.params as { businessId: string };
    const {
      type,
      invoiceNumber,
      sellerMst,
      buyerMst,
      sellerName,
      buyerName,
      date,
      amount,
      vatRate,
      description,
      notes,
      taxPeriodId,
    } = req.body as {
      type: VatInvoiceType;
      invoiceNumber: string;
      sellerMst?: string;
      buyerMst?: string;
      sellerName?: string;
      buyerName?: string;
      date: string;
      amount: number;
      vatRate: number;
      description?: string;
      notes?: string;
      taxPeriodId?: string;
    };

    if (!type || !invoiceNumber || !date || amount === undefined || vatRate === undefined) {
      const err: AppError = new Error('Missing required fields: type, invoiceNumber, date, amount, vatRate');
      err.statusCode = 400;
      return next(err);
    }

    if (!validateVatRate(vatRate, next)) return;

    if (amount <= 0) {
      const err: AppError = new Error('amount must be positive');
      err.statusCode = 400;
      return next(err);
    }

    const vatAmount = Math.round(amount * (vatRate / 100));
    const totalAmount = amount + vatAmount;

    const invoice = await prisma.vatInvoice.create({
      data: {
        businessProfileId: businessId,
        type,
        invoiceNumber,
        sellerMst: sellerMst ?? null,
        buyerMst: buyerMst ?? null,
        sellerName: sellerName ?? null,
        buyerName: buyerName ?? null,
        date: new Date(date),
        amount,
        vatRate,
        vatAmount,
        totalAmount,
        description: description ?? null,
        notes: notes ?? null,
        taxPeriodId: taxPeriodId ?? null,
      },
    });

    res.status(201).json({ data: invoice });
  } catch (err) {
    next(err);
  }
}

// ---------------------------------------------------------------------------
// Update VAT invoice
// ---------------------------------------------------------------------------

export async function updateVatInvoice(req: Request, res: Response, next: NextFunction): Promise<void> {
  try {
    const { businessId, invoiceId } = req.params as { businessId: string; invoiceId: string };

    const existing = await prisma.vatInvoice.findFirst({
      where: { id: invoiceId, businessProfileId: businessId },
    });
    if (!existing) {
      const err: AppError = new Error('VAT invoice not found');
      err.statusCode = 404;
      return next(err);
    }

    const { vatRate, amount, notes, description, taxPeriodId } = req.body as Partial<{
      vatRate: number;
      amount: number;
      notes: string;
      description: string;
      taxPeriodId: string;
    }>;

    if (vatRate !== undefined && !validateVatRate(vatRate, next)) return;

    const resolvedAmount = amount ?? Number(existing.amount);
    const resolvedVatRate = vatRate ?? Number(existing.vatRate);
    const recalculate = amount !== undefined || vatRate !== undefined;

    const vatAmount = recalculate ? Math.round(resolvedAmount * (resolvedVatRate / 100)) : undefined;
    const totalAmount = recalculate ? resolvedAmount + vatAmount! : undefined;

    const invoice = await prisma.vatInvoice.update({
      where: { id: invoiceId },
      data: {
        ...(amount !== undefined && { amount }),
        ...(vatRate !== undefined && { vatRate }),
        ...(vatAmount !== undefined && { vatAmount }),
        ...(totalAmount !== undefined && { totalAmount }),
        ...(notes !== undefined && { notes }),
        ...(description !== undefined && { description }),
        ...(taxPeriodId !== undefined && { taxPeriodId }),
      },
    });

    res.json({ data: invoice });
  } catch (err) {
    next(err);
  }
}

// ---------------------------------------------------------------------------
// Delete VAT invoice
// ---------------------------------------------------------------------------

export async function deleteVatInvoice(req: Request, res: Response, next: NextFunction): Promise<void> {
  try {
    const { businessId, invoiceId } = req.params as { businessId: string; invoiceId: string };

    const existing = await prisma.vatInvoice.findFirst({
      where: { id: invoiceId, businessProfileId: businessId },
    });
    if (!existing) {
      const err: AppError = new Error('VAT invoice not found');
      err.statusCode = 404;
      return next(err);
    }

    await prisma.vatInvoice.delete({ where: { id: invoiceId } });
    res.status(204).send();
  } catch (err) {
    next(err);
  }
}

// Re-export pure utility for direct use in tests
export { getNextTaxDeadlines } from '../services/taxCalendar';

export async function getTaxCalendar(req: Request, res: Response, next: NextFunction): Promise<void> {
  try {
    const { count = '3' } = req.query as { count?: string };
    const n = Math.min(Math.max(parseInt(count, 10) || 3, 1), 12);

    const deadlines = getNextTaxDeadlines(n);

    res.json({ data: deadlines });
  } catch (err) {
    next(err);
  }
}
