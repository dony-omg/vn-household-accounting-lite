/**
 * Analytics Controller — Epic C
 *
 * GET /analytics/cash-flow?businessProfileId=&horizon=30
 * GET /analytics/revenue-expense?businessProfileId=&period=monthly|quarterly|ytd
 * GET /analytics/health-score?businessProfileId=
 * GET /analytics/tax-liability?businessProfileId=
 * POST /analytics/export?businessProfileId=&format=pdf|csv
 */

import { Request, Response, NextFunction } from 'express';
import prisma from '../config/database';
import { forecastCashFlow } from '../services/analytics/forecast';
import { computeHealthScore } from '../services/analytics/healthScore';
import { analyticsCache } from '../services/analytics/cache';
import type { AppError } from '../middleware/errorHandler';
import PDFDocument from 'pdfkit';

// ---------------------------------------------------------------------------
// GET /analytics/cash-flow
// ---------------------------------------------------------------------------
export async function getCashFlowForecast(
  req: Request,
  res: Response,
  next: NextFunction,
): Promise<void> {
  try {
    const { businessProfileId, horizon = '30' } = req.query as {
      businessProfileId?: string;
      horizon?: string;
    };

    if (!businessProfileId) {
      const err: AppError = new Error('businessProfileId is required');
      err.statusCode = 400;
      return next(err);
    }

    const horizonDays = Math.min(90, Math.max(1, parseInt(horizon, 10) || 30));
    const cacheKey = `cashflow:${businessProfileId}:${horizonDays}`;
    const cached = analyticsCache.get(cacheKey);
    if (cached) {
      res.json(cached);
      return;
    }

    // Get daily net cash flow for the past 90 days
    const since = new Date();
    since.setDate(since.getDate() - 90);

    const txns = await prisma.transaction.findMany({
      where: { businessProfileId, date: { gte: since } },
      select: { date: true, type: true, totalAmount: true },
      orderBy: { date: 'asc' },
    });

    // Aggregate into daily net values
    const dailyMap = new Map<string, number>();
    for (const tx of txns) {
      const day = tx.date.toISOString().split('T')[0]!;
      const existing = dailyMap.get(day) ?? 0;
      const amount = parseFloat(tx.totalAmount.toString());
      dailyMap.set(day, existing + (tx.type === 'REVENUE' ? amount : -amount));
    }

    // Fill in gaps with 0
    const history: number[] = [];
    const cur = new Date(since);
    const now = new Date();
    while (cur <= now) {
      const key = cur.toISOString().split('T')[0]!;
      history.push(dailyMap.get(key) ?? 0);
      cur.setDate(cur.getDate() + 1);
    }

    const result = forecastCashFlow(history, horizonDays);
    analyticsCache.set(cacheKey, result);
    res.json(result);
  } catch (err) {
    next(err);
  }
}

// ---------------------------------------------------------------------------
// GET /analytics/revenue-expense
// ---------------------------------------------------------------------------
export async function getRevenueExpense(
  req: Request,
  res: Response,
  next: NextFunction,
): Promise<void> {
  try {
    const { businessProfileId, period = 'monthly' } = req.query as {
      businessProfileId?: string;
      period?: string;
    };

    if (!businessProfileId) {
      const err: AppError = new Error('businessProfileId is required');
      err.statusCode = 400;
      return next(err);
    }

    if (!['monthly', 'quarterly', 'ytd'].includes(period)) {
      const err: AppError = new Error('period must be monthly, quarterly, or ytd');
      err.statusCode = 400;
      return next(err);
    }

    const cacheKey = `rev-exp:${businessProfileId}:${period}`;
    const cached = analyticsCache.get(cacheKey);
    if (cached) {
      res.json(cached);
      return;
    }

    const now = new Date();
    let since: Date;

    if (period === 'ytd') {
      since = new Date(now.getFullYear(), 0, 1);
    } else if (period === 'quarterly') {
      since = new Date(now.getFullYear(), 0, 1); // start of year for quarterly
    } else {
      // monthly: last 12 months
      since = new Date(now.getFullYear() - 1, now.getMonth(), 1);
    }

    const txns = await prisma.transaction.findMany({
      where: { businessProfileId, date: { gte: since }, type: { in: ['REVENUE', 'EXPENSE'] } },
      select: { date: true, type: true, totalAmount: true, categoryId: true },
      orderBy: { date: 'asc' },
    });

    const buckets = new Map<string, { revenue: number; expense: number }>();

    for (const tx of txns) {
      let key: string;
      const y = tx.date.getFullYear();
      const m = tx.date.getMonth() + 1;

      if (period === 'ytd') {
        key = `${y}`;
      } else if (period === 'quarterly') {
        const q = Math.ceil(m / 3);
        key = `${y}-Q${q}`;
      } else {
        key = `${y}-${String(m).padStart(2, '0')}`;
      }

      const existing = buckets.get(key) ?? { revenue: 0, expense: 0 };
      const amount = parseFloat(tx.totalAmount.toString());
      if (tx.type === 'REVENUE') existing.revenue += amount;
      else existing.expense += amount;
      buckets.set(key, existing);
    }

    const data = Array.from(buckets.entries())
      .sort(([a], [b]) => a.localeCompare(b))
      .map(([period, { revenue, expense }]) => ({
        period,
        revenue: Math.round(revenue),
        expense: Math.round(expense),
        netIncome: Math.round(revenue - expense),
        margin: revenue > 0 ? Math.round(((revenue - expense) / revenue) * 10000) / 100 : 0,
      }));

    const result = { period, data };
    analyticsCache.set(cacheKey, result);
    res.json(result);
  } catch (err) {
    next(err);
  }
}

// ---------------------------------------------------------------------------
// GET /analytics/health-score
// ---------------------------------------------------------------------------
export async function getHealthScore(
  req: Request,
  res: Response,
  next: NextFunction,
): Promise<void> {
  try {
    const { businessProfileId } = req.query as { businessProfileId?: string };

    if (!businessProfileId) {
      const err: AppError = new Error('businessProfileId is required');
      err.statusCode = 400;
      return next(err);
    }

    const cacheKey = `health:${businessProfileId}`;
    const cached = analyticsCache.get(cacheKey);
    if (cached) {
      res.json(cached);
      return;
    }

    const now = new Date();
    const currentStart = new Date(now.getFullYear(), now.getMonth(), 1);
    const priorStart = new Date(now.getFullYear(), now.getMonth() - 1, 1);
    const priorEnd = new Date(now.getFullYear(), now.getMonth(), 0);

    const [currentTxns, priorTxns] = await Promise.all([
      prisma.transaction.findMany({
        where: { businessProfileId, date: { gte: currentStart }, type: { in: ['REVENUE', 'EXPENSE'] } },
        select: { type: true, totalAmount: true },
      }),
      prisma.transaction.findMany({
        where: { businessProfileId, date: { gte: priorStart, lte: priorEnd }, type: { in: ['REVENUE', 'EXPENSE'] } },
        select: { type: true, totalAmount: true },
      }),
    ]);

    const sum = (txns: typeof currentTxns, type: 'REVENUE' | 'EXPENSE') =>
      txns
        .filter((t) => t.type === type)
        .reduce((acc, t) => acc + parseFloat(t.totalAmount.toString()), 0);

    const result = computeHealthScore({
      currentRevenue: sum(currentTxns, 'REVENUE'),
      currentExpenses: sum(currentTxns, 'EXPENSE'),
      priorRevenue: sum(priorTxns, 'REVENUE'),
      priorExpenses: sum(priorTxns, 'EXPENSE'),
    });

    analyticsCache.set(cacheKey, result);
    res.json(result);
  } catch (err) {
    next(err);
  }
}

// ---------------------------------------------------------------------------
// GET /analytics/tax-liability
// ---------------------------------------------------------------------------
export async function getTaxLiability(
  req: Request,
  res: Response,
  next: NextFunction,
): Promise<void> {
  try {
    const { businessProfileId } = req.query as { businessProfileId?: string };

    if (!businessProfileId) {
      const err: AppError = new Error('businessProfileId is required');
      err.statusCode = 400;
      return next(err);
    }

    const cacheKey = `tax-liability:${businessProfileId}`;
    const cached = analyticsCache.get(cacheKey);
    if (cached) {
      res.json(cached);
      return;
    }

    // Get the current open tax period
    const openPeriod = await prisma.taxPeriod.findFirst({
      where: { businessProfileId, status: 'OPEN' },
      orderBy: { startDate: 'desc' },
      include: { vatRecord: true, pitRecord: true },
    });

    const result = {
      taxPeriodId: openPeriod?.id ?? null,
      taxPeriodType: openPeriod?.type ?? null,
      vatOwed: openPeriod?.vatRecord
        ? parseFloat(openPeriod.vatRecord.payableVatAmount.toString())
        : 0,
      pitEstimate: openPeriod?.pitRecord
        ? parseFloat(openPeriod.pitRecord.pitAmount.toString())
        : 0,
      totalOwed: openPeriod
        ? (openPeriod.vatRecord
            ? parseFloat(openPeriod.vatRecord.payableVatAmount.toString())
            : 0) +
          (openPeriod.pitRecord
            ? parseFloat(openPeriod.pitRecord.pitAmount.toString())
            : 0)
        : 0,
      dueDate: openPeriod?.vatRecord?.dueDate ?? null,
    };

    analyticsCache.set(cacheKey, result);
    res.json(result);
  } catch (err) {
    next(err);
  }
}

// ---------------------------------------------------------------------------
// POST /analytics/export
// ---------------------------------------------------------------------------
export async function exportAnalytics(
  req: Request,
  res: Response,
  next: NextFunction,
): Promise<void> {
  try {
    const { businessProfileId, format = 'csv' } = req.query as {
      businessProfileId?: string;
      format?: string;
    };

    if (!businessProfileId) {
      const err: AppError = new Error('businessProfileId is required');
      err.statusCode = 400;
      return next(err);
    }
    if (!['pdf', 'csv'].includes(format)) {
      const err: AppError = new Error('format must be pdf or csv');
      err.statusCode = 400;
      return next(err);
    }

    const now = new Date();
    const since = new Date(now.getFullYear(), 0, 1); // YTD

    const txns = await prisma.transaction.findMany({
      where: { businessProfileId, date: { gte: since }, type: { in: ['REVENUE', 'EXPENSE'] } },
      select: { date: true, type: true, description: true, totalAmount: true },
      orderBy: { date: 'asc' },
    });

    const business = await prisma.businessProfile.findUnique({
      where: { id: businessProfileId },
      select: { businessName: true, taxCode: true },
    });

    if (format === 'pdf') {
      res.setHeader('Content-Type', 'application/pdf');
      res.setHeader(
        'Content-Disposition',
        `attachment; filename="analytics-${businessProfileId}-${now.toISOString().split('T')[0]}.pdf"`,
      );

      const doc = new PDFDocument({ margin: 50 });
      doc.pipe(res);

      doc.fontSize(16).text(`Analytics Report — ${business?.businessName ?? businessProfileId}`, { align: 'center' });
      doc.fontSize(10).text(`Tax Code: ${business?.taxCode ?? 'N/A'}`, { align: 'center' });
      doc.moveDown();
      doc.fontSize(12).text(`YTD Transactions (${now.getFullYear()}):`);
      doc.moveDown(0.5);

      let totalRevenue = 0;
      let totalExpense = 0;

      for (const tx of txns) {
        const amount = parseFloat(tx.totalAmount.toString());
        const dateStr = tx.date.toISOString().split('T')[0];
        const sign = tx.type === 'REVENUE' ? '+' : '-';
        doc.fontSize(9).text(`${dateStr}  ${sign}${amount.toLocaleString('vi-VN')} VND  ${tx.description}`);
        if (tx.type === 'REVENUE') totalRevenue += amount;
        else totalExpense += amount;
      }

      doc.moveDown();
      doc.fontSize(12).text(`Total Revenue: ${totalRevenue.toLocaleString('vi-VN')} VND`);
      doc.text(`Total Expenses: ${totalExpense.toLocaleString('vi-VN')} VND`);
      doc.text(`Net Income: ${(totalRevenue - totalExpense).toLocaleString('vi-VN')} VND`);

      doc.end();
    } else {
      // CSV export
      res.setHeader('Content-Type', 'text/csv; charset=utf-8');
      res.setHeader(
        'Content-Disposition',
        `attachment; filename="analytics-${businessProfileId}-${now.toISOString().split('T')[0]}.csv"`,
      );

      const lines = [
        'Date,Type,Description,Amount (VND)',
        ...txns.map((tx) => {
          const amount = parseFloat(tx.totalAmount.toString());
          const sign = tx.type === 'REVENUE' ? '' : '-';
          return `${tx.date.toISOString().split('T')[0]},${tx.type},"${tx.description.replace(/"/g, '""')}",${sign}${amount}`;
        }),
      ];

      res.send(lines.join('\r\n'));
    }
  } catch (err) {
    next(err);
  }
}
