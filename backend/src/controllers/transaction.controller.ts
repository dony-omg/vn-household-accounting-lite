import { Request, Response, NextFunction } from 'express';
import { Prisma, TransactionType, PaymentMethod } from '@prisma/client';
import prisma from '../config/database';
import { AppError } from '../middleware/errorHandler';

const TRANSACTION_INCLUDE = {
  category: true,
  debitAccount: true,
  creditAccount: true,
} as const;

export async function listTransactions(req: Request, res: Response, next: NextFunction): Promise<void> {
  try {
    const { businessId } = req.params as { businessId: string };
    const {
      type,
      categoryId,
      dateFrom,
      dateTo,
      taxPeriodId,
      page = '1',
      limit = '50',
    } = req.query as {
      type?: string;
      categoryId?: string;
      dateFrom?: string;
      dateTo?: string;
      taxPeriodId?: string;
      page?: string;
      limit?: string;
    };

    const pageNum = Math.max(1, parseInt(page, 10));
    const limitNum = Math.min(200, Math.max(1, parseInt(limit, 10)));
    const skip = (pageNum - 1) * limitNum;

    const where: Prisma.TransactionWhereInput = {
      businessProfileId: businessId,
      ...(type && { type: type as TransactionType }),
      ...(categoryId && { categoryId }),
      ...(taxPeriodId && { taxPeriodId }),
      ...((dateFrom || dateTo) && {
        date: {
          ...(dateFrom && { gte: new Date(dateFrom) }),
          ...(dateTo && { lte: new Date(dateTo) }),
        },
      }),
    };

    const [transactions, total] = await Promise.all([
      prisma.transaction.findMany({
        where,
        include: TRANSACTION_INCLUDE,
        orderBy: { date: 'desc' },
        skip,
        take: limitNum,
      }),
      prisma.transaction.count({ where }),
    ]);

    res.json({
      data: transactions,
      meta: { total, page: pageNum, limit: limitNum, pages: Math.ceil(total / limitNum) },
    });
  } catch (err) {
    next(err);
  }
}

export async function getTransaction(req: Request, res: Response, next: NextFunction): Promise<void> {
  try {
    const { businessId, transactionId } = req.params as { businessId: string; transactionId: string };

    const tx = await prisma.transaction.findFirst({
      where: { id: transactionId, businessProfileId: businessId },
      include: TRANSACTION_INCLUDE,
    });
    if (!tx) {
      const err: AppError = new Error('Transaction not found');
      err.statusCode = 404;
      return next(err);
    }
    res.json({ data: tx });
  } catch (err) {
    next(err);
  }
}

export async function createTransaction(req: Request, res: Response, next: NextFunction): Promise<void> {
  try {
    const { businessId } = req.params as { businessId: string };
    const {
      type,
      categoryId,
      debitAccountId,
      creditAccountId,
      amount,
      vatRate = 0,
      date,
      description,
      reference,
      paymentMethod,
      taxPeriodId,
    } = req.body as {
      type: TransactionType;
      categoryId: string;
      debitAccountId: string;
      creditAccountId: string;
      amount: number;
      vatRate?: number;
      date: string;
      description: string;
      reference?: string;
      paymentMethod?: PaymentMethod;
      taxPeriodId?: string;
    };

    if (!type || !categoryId || !debitAccountId || !creditAccountId || amount === undefined || !date || !description) {
      const err: AppError = new Error('Missing required fields: type, categoryId, debitAccountId, creditAccountId, amount, date, description');
      err.statusCode = 400;
      return next(err);
    }

    if (amount <= 0) {
      const err: AppError = new Error('amount must be a positive number');
      err.statusCode = 400;
      return next(err);
    }

    // Validate VAT rate: only 0%, 5%, 10% permitted per Decree 15/2022/ND-CP
    const ALLOWED_VAT_RATES = [0, 0.05, 0.1];
    if (!ALLOWED_VAT_RATES.includes(vatRate)) {
      const err: AppError = new Error(`Invalid VAT rate ${vatRate}. Allowed values: 0, 0.05, 0.1 (per Decree 15/2022/ND-CP)`);
      err.statusCode = 400;
      return next(err);
    }

    // Duplicate prevention: reject if a transaction with the same reference already exists for this business
    if (reference) {
      const duplicate = await prisma.transaction.findFirst({
        where: { businessProfileId: businessId, reference },
      });
      if (duplicate) {
        const err: AppError = new Error(`A transaction with reference '${reference}' already exists`);
        err.statusCode = 409;
        return next(err);
      }
    }

    const vatAmount = Math.round(amount * vatRate);
    const totalAmount = amount + vatAmount;

    const tx = await prisma.$transaction(async (trx) => {
      const transaction = await trx.transaction.create({
        data: {
          businessProfileId: businessId,
          type,
          categoryId,
          debitAccountId,
          creditAccountId,
          amount,
          vatRate,
          vatAmount,
          totalAmount,
          date: new Date(date),
          description,
          reference,
          ...(paymentMethod && { paymentMethod }),
          ...(taxPeriodId && { taxPeriodId }),
        },
        include: TRANSACTION_INCLUDE,
      });

      // Update account balances
      await trx.account.update({
        where: { id: debitAccountId },
        data: { balance: { increment: totalAmount } },
      });
      await trx.account.update({
        where: { id: creditAccountId },
        data: { balance: { decrement: totalAmount } },
      });

      // Update tax period totals if linked
      if (taxPeriodId) {
        if (type === 'REVENUE') {
          await trx.taxPeriod.update({
            where: { id: taxPeriodId },
            data: {
              totalRevenue: { increment: totalAmount },
              netIncome: { increment: totalAmount },
            },
          });
        } else if (type === 'EXPENSE') {
          await trx.taxPeriod.update({
            where: { id: taxPeriodId },
            data: {
              totalExpense: { increment: totalAmount },
              netIncome: { decrement: totalAmount },
            },
          });
        }
      }

      return transaction;
    });

    res.status(201).json({ data: tx });
  } catch (err) {
    next(err);
  }
}

export async function updateTransaction(req: Request, res: Response, next: NextFunction): Promise<void> {
  try {
    const { businessId, transactionId } = req.params as { businessId: string; transactionId: string };

    const existing = await prisma.transaction.findFirst({
      where: { id: transactionId, businessProfileId: businessId },
      include: { taxPeriod: true },
    });
    if (!existing) {
      const err: AppError = new Error('Transaction not found');
      err.statusCode = 404;
      return next(err);
    }

    if (existing.taxPeriod && existing.taxPeriod.status !== 'OPEN') {
      const err: AppError = new Error('Cannot edit a transaction in a closed or filed tax period');
      err.statusCode = 422;
      return next(err);
    }

    const { description, reference, date } = req.body as {
      description?: string;
      reference?: string;
      date?: string;
    };

    const updated = await prisma.transaction.update({
      where: { id: transactionId },
      data: {
        ...(description && { description }),
        ...(reference !== undefined && { reference }),
        ...(date && { date: new Date(date) }),
      },
      include: TRANSACTION_INCLUDE,
    });

    res.json({ data: updated });
  } catch (err) {
    next(err);
  }
}

export async function deleteTransaction(req: Request, res: Response, next: NextFunction): Promise<void> {
  try {
    const { businessId, transactionId } = req.params as { businessId: string; transactionId: string };

    const existing = await prisma.transaction.findFirst({
      where: { id: transactionId, businessProfileId: businessId },
      include: { taxPeriod: true },
    });
    if (!existing) {
      const err: AppError = new Error('Transaction not found');
      err.statusCode = 404;
      return next(err);
    }

    if (existing.taxPeriod && existing.taxPeriod.status !== 'OPEN') {
      const err: AppError = new Error('Cannot delete a transaction in a closed or filed tax period');
      err.statusCode = 422;
      return next(err);
    }

    await prisma.$transaction(async (trx) => {
      await trx.transaction.delete({ where: { id: transactionId } });

      // Reverse account balance changes
      await trx.account.update({
        where: { id: existing.debitAccountId },
        data: { balance: { decrement: existing.totalAmount } },
      });
      await trx.account.update({
        where: { id: existing.creditAccountId },
        data: { balance: { increment: existing.totalAmount } },
      });

      // Reverse tax period totals
      if (existing.taxPeriodId) {
        if (existing.type === 'REVENUE') {
          await trx.taxPeriod.update({
            where: { id: existing.taxPeriodId },
            data: {
              totalRevenue: { decrement: existing.totalAmount },
              netIncome: { decrement: existing.totalAmount },
            },
          });
        } else if (existing.type === 'EXPENSE') {
          await trx.taxPeriod.update({
            where: { id: existing.taxPeriodId },
            data: {
              totalExpense: { decrement: existing.totalAmount },
              netIncome: { increment: existing.totalAmount },
            },
          });
        }
      }
    });

    res.status(204).send();
  } catch (err) {
    next(err);
  }
}

export async function getDailySummary(req: Request, res: Response, next: NextFunction): Promise<void> {
  try {
    const { businessId } = req.params as { businessId: string };
    const { dateFrom, dateTo } = req.query as { dateFrom?: string; dateTo?: string };

    const where: Prisma.TransactionWhereInput = {
      businessProfileId: businessId,
      ...((dateFrom || dateTo) && {
        date: {
          ...(dateFrom && { gte: new Date(dateFrom) }),
          ...(dateTo && { lte: new Date(dateTo) }),
        },
      }),
    };

    const transactions = await prisma.transaction.findMany({
      where,
      include: TRANSACTION_INCLUDE,
      orderBy: [{ date: 'asc' }, { createdAt: 'asc' }],
    });

    // Group by date (YYYY-MM-DD)
    const dayMap = new Map<string, {
      date: string;
      transactions: typeof transactions;
      totalRevenue: number;
      totalExpense: number;
      netBalance: number;
    }>();

    for (const tx of transactions) {
      const dateKey = tx.date.toISOString().slice(0, 10);
      if (!dayMap.has(dateKey)) {
        dayMap.set(dateKey, { date: dateKey, transactions: [], totalRevenue: 0, totalExpense: 0, netBalance: 0 });
      }
      const day = dayMap.get(dateKey)!;
      day.transactions.push(tx);
      const amount = Number(tx.totalAmount);
      if (tx.type === 'REVENUE') {
        day.totalRevenue += amount;
      } else if (tx.type === 'EXPENSE') {
        day.totalExpense += amount;
      }
      day.netBalance = day.totalRevenue - day.totalExpense;
    }

    // Build sorted days with running cumulative balance
    const days = Array.from(dayMap.values()).sort((a, b) => a.date.localeCompare(b.date));
    let runningBalance = 0;
    for (const day of days) {
      runningBalance += day.netBalance;
      (day as Record<string, unknown>)['runningBalance'] = runningBalance;
    }

    res.json({ data: days });
  } catch (err) {
    next(err);
  }
}

export async function getBalance(req: Request, res: Response, next: NextFunction): Promise<void> {
  try {
    const { businessId } = req.params as { businessId: string };
    const { dateFrom, dateTo } = req.query as { dateFrom?: string; dateTo?: string };

    const dateFilter: Prisma.TransactionWhereInput = {
      businessProfileId: businessId,
      ...((dateFrom || dateTo) && {
        date: {
          ...(dateFrom && { gte: new Date(dateFrom) }),
          ...(dateTo && { lte: new Date(dateTo) }),
        },
      }),
    };

    const [revenueAgg, expenseAgg] = await Promise.all([
      prisma.transaction.aggregate({
        where: { ...dateFilter, type: 'REVENUE' },
        _sum: { totalAmount: true },
        _count: true,
      }),
      prisma.transaction.aggregate({
        where: { ...dateFilter, type: 'EXPENSE' },
        _sum: { totalAmount: true },
        _count: true,
      }),
    ]);

    const totalRevenue = Number(revenueAgg._sum.totalAmount ?? 0);
    const totalExpense = Number(expenseAgg._sum.totalAmount ?? 0);

    res.json({
      data: {
        totalRevenue,
        totalExpense,
        netBalance: totalRevenue - totalExpense,
        revenueCount: revenueAgg._count,
        expenseCount: expenseAgg._count,
        ...(dateFrom && { dateFrom }),
        ...(dateTo && { dateTo }),
      },
    });
  } catch (err) {
    next(err);
  }
}
