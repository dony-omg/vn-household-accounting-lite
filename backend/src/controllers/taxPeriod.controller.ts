import { Request, Response, NextFunction } from 'express';
import { TaxPeriodType, TaxPeriodStatus, VatMethod } from '@prisma/client';
import PDFDocument from 'pdfkit';
import prisma from '../config/database';
import { AppError } from '../middleware/errorHandler';

// ---------------------------------------------------------------------------
// Tax period CRUD
// ---------------------------------------------------------------------------

export async function listTaxPeriods(req: Request, res: Response, next: NextFunction): Promise<void> {
  try {
    const { businessId } = req.params as { businessId: string };
    const { year, status } = req.query as { year?: string; status?: string };

    const periods = await prisma.taxPeriod.findMany({
      where: {
        businessProfileId: businessId,
        ...(year && { year: parseInt(year, 10) }),
        ...(status && { status: status as TaxPeriodStatus }),
      },
      include: { vatRecord: true, pitRecord: true },
      orderBy: [{ year: 'desc' }, { month: 'desc' }, { quarter: 'desc' }],
    });

    res.json({ data: periods });
  } catch (err) {
    next(err);
  }
}

export async function createTaxPeriod(req: Request, res: Response, next: NextFunction): Promise<void> {
  try {
    const { businessId } = req.params as { businessId: string };
    const { type, year, quarter, month, startDate, endDate } = req.body as {
      type: TaxPeriodType;
      year: number;
      quarter?: number;
      month?: number;
      startDate: string;
      endDate: string;
    };

    if (!type || !year || !startDate || !endDate) {
      const err: AppError = new Error('Missing required fields: type, year, startDate, endDate');
      err.statusCode = 400;
      return next(err);
    }

    if (type === 'QUARTERLY' && !quarter) {
      const err: AppError = new Error('quarter (1-4) is required for QUARTERLY periods');
      err.statusCode = 400;
      return next(err);
    }

    if (type === 'MONTHLY' && !month) {
      const err: AppError = new Error('month (1-12) is required for MONTHLY periods');
      err.statusCode = 400;
      return next(err);
    }

    const period = await prisma.taxPeriod.create({
      data: {
        businessProfileId: businessId,
        type,
        year,
        quarter: quarter ?? null,
        month: month ?? null,
        startDate: new Date(startDate),
        endDate: new Date(endDate),
      },
    });

    res.status(201).json({ data: period });
  } catch (err) {
    next(err);
  }
}

export async function getTaxPeriod(req: Request, res: Response, next: NextFunction): Promise<void> {
  try {
    const { businessId, periodId } = req.params as { businessId: string; periodId: string };

    const period = await prisma.taxPeriod.findFirst({
      where: { id: periodId, businessProfileId: businessId },
      include: { vatRecord: true, pitRecord: true },
    });
    if (!period) {
      const err: AppError = new Error('Tax period not found');
      err.statusCode = 404;
      return next(err);
    }
    res.json({ data: period });
  } catch (err) {
    next(err);
  }
}

export async function updateTaxPeriod(req: Request, res: Response, next: NextFunction): Promise<void> {
  try {
    const { businessId, periodId } = req.params as { businessId: string; periodId: string };

    const existing = await prisma.taxPeriod.findFirst({
      where: { id: periodId, businessProfileId: businessId },
    });
    if (!existing) {
      const err: AppError = new Error('Tax period not found');
      err.statusCode = 404;
      return next(err);
    }

    const { status } = req.body as { status?: TaxPeriodStatus };

    const period = await prisma.taxPeriod.update({
      where: { id: periodId },
      data: { ...(status && { status }) },
      include: { vatRecord: true, pitRecord: true },
    });
    res.json({ data: period });
  } catch (err) {
    next(err);
  }
}

// ---------------------------------------------------------------------------
// Tax declaration generation
// ---------------------------------------------------------------------------

/**
 * POST /businesses/:businessId/tax-periods/:periodId/calculate
 *
 * Auto-generates (or updates) VatRecord + PitRecord for the given tax period
 * based on the period's accumulated revenue/expense totals and the business
 * profile's vatMethod, defaultVatRate, etc.
 *
 * VAT (DIRECT method):  vatAmount = taxableRevenue × vatRate
 * VAT (DEDUCTION):      payableVAT = vatAmount - inputVatAmount (≥ 0)
 * PIT:                  taxableIncome = grossRevenue × (1 - expenseDeductionRate / 100)
 *                        pitAmount = taxableIncome × pitRate / 100
 */
export async function calculateTaxDeclaration(
  req: Request,
  res: Response,
  next: NextFunction,
): Promise<void> {
  try {
    const { businessId, periodId } = req.params as { businessId: string; periodId: string };

    // Optional overrides from request body
    const {
      vatRate: vatRateOverride,
      inputVatAmount = 0,
      expenseDeductionRate = 40, // default 40% per Circular 88 for most business types
      pitRate = 0.5, // default 0.5% for trading; caller should pass the correct rate
      dueDate,
      notes,
    } = req.body as {
      vatRate?: number;
      inputVatAmount?: number;
      expenseDeductionRate?: number;
      pitRate?: number;
      dueDate?: string;
      notes?: string;
    };

    const [period, business] = await Promise.all([
      prisma.taxPeriod.findFirst({
        where: { id: periodId, businessProfileId: businessId },
        include: { vatRecord: true, pitRecord: true },
      }),
      prisma.businessProfile.findUnique({ where: { id: businessId } }),
    ]);

    if (!period) {
      const err: AppError = new Error('Tax period not found');
      err.statusCode = 404;
      return next(err);
    }
    if (!business) {
      const err: AppError = new Error('Business not found');
      err.statusCode = 404;
      return next(err);
    }

    const vatMethod: VatMethod = business.vatMethod;
    const vatRate = vatRateOverride ?? Number(business.defaultVatRate);
    const totalRevenue = Number(period.totalRevenue);
    const taxableRevenue = totalRevenue; // All revenue is taxable unless caller overrides

    // VAT calculation
    const vatAmount = Math.round(totalRevenue * (vatRate / 100));
    const inputVat = Math.round(inputVatAmount);
    const payableVatAmount = Math.max(0, vatAmount - inputVat);

    // PIT calculation
    const grossRevenue = totalRevenue;
    const deductibleExpenses = Math.round(grossRevenue * (expenseDeductionRate / 100));
    const taxableIncome = Math.max(0, grossRevenue - deductibleExpenses);
    const pitAmount = Math.round(taxableIncome * (pitRate / 100));

    const declarationDueDate = dueDate ? new Date(dueDate) : new Date(period.endDate.getTime() + 30 * 24 * 60 * 60 * 1000); // 30 days after period end

    const result = await prisma.$transaction(async (trx) => {
      // Upsert VAT record
      const vatRecord = await trx.vatRecord.upsert({
        where: { taxPeriodId: periodId },
        create: {
          taxPeriodId: periodId,
          businessProfileId: businessId,
          method: vatMethod,
          totalRevenue,
          taxableRevenue,
          vatRate,
          vatAmount,
          inputVatAmount: inputVat,
          payableVatAmount,
          dueDate: declarationDueDate,
          notes,
        },
        update: {
          method: vatMethod,
          totalRevenue,
          taxableRevenue,
          vatRate,
          vatAmount,
          inputVatAmount: inputVat,
          payableVatAmount,
          dueDate: declarationDueDate,
          ...(notes !== undefined && { notes }),
        },
      });

      // Upsert PIT record
      const pitRecord = await trx.pitRecord.upsert({
        where: { taxPeriodId: periodId },
        create: {
          taxPeriodId: periodId,
          businessProfileId: businessId,
          grossRevenue,
          expenseDeductionRate,
          deductibleExpenses,
          taxableIncome,
          pitRate,
          pitAmount,
          dueDate: declarationDueDate,
          notes,
        },
        update: {
          grossRevenue,
          expenseDeductionRate,
          deductibleExpenses,
          taxableIncome,
          pitRate,
          pitAmount,
          dueDate: declarationDueDate,
          ...(notes !== undefined && { notes }),
        },
      });

      return { vatRecord, pitRecord };
    });

    res.json({
      data: {
        taxPeriodId: periodId,
        vat: {
          method: vatMethod,
          totalRevenue,
          taxableRevenue,
          vatRate,
          vatAmount,
          inputVatAmount: inputVat,
          payableVatAmount,
          dueDate: declarationDueDate,
          record: result.vatRecord,
        },
        pit: {
          grossRevenue,
          expenseDeductionRate,
          deductibleExpenses,
          taxableIncome,
          pitRate,
          pitAmount,
          dueDate: declarationDueDate,
          record: result.pitRecord,
        },
        totalTaxPayable: payableVatAmount + pitAmount,
      },
    });
  } catch (err) {
    next(err);
  }
}

/**
 * GET /businesses/:businessId/tax-periods/:periodId/summary
 *
 * Returns a full tax declaration summary for the period (read-only).
 */
export async function getTaxSummary(req: Request, res: Response, next: NextFunction): Promise<void> {
  try {
    const { businessId, periodId } = req.params as { businessId: string; periodId: string };

    const period = await prisma.taxPeriod.findFirst({
      where: { id: periodId, businessProfileId: businessId },
      include: {
        vatRecord: true,
        pitRecord: true,
        transactions: {
          select: { type: true, totalAmount: true, vatAmount: true },
        },
      },
    });

    if (!period) {
      const err: AppError = new Error('Tax period not found');
      err.statusCode = 404;
      return next(err);
    }

    const revenueTransactions = period.transactions.filter((t) => t.type === 'REVENUE');
    const expenseTransactions = period.transactions.filter((t) => t.type === 'EXPENSE');

    res.json({
      data: {
        period: {
          id: period.id,
          type: period.type,
          year: period.year,
          quarter: period.quarter,
          month: period.month,
          startDate: period.startDate,
          endDate: period.endDate,
          status: period.status,
        },
        financials: {
          totalRevenue: Number(period.totalRevenue),
          totalExpense: Number(period.totalExpense),
          netIncome: Number(period.netIncome),
          transactionCount: period.transactions.length,
          revenueCount: revenueTransactions.length,
          expenseCount: expenseTransactions.length,
          totalVatCollected: revenueTransactions.reduce((s, t) => s + Number(t.vatAmount), 0),
        },
        vatDeclaration: period.vatRecord,
        pitDeclaration: period.pitRecord,
        totalTaxPayable: period.vatRecord && period.pitRecord
          ? Number(period.vatRecord.payableVatAmount) + Number(period.pitRecord.pitAmount)
          : null,
      },
    });
  } catch (err) {
    next(err);
  }
}

// ---------------------------------------------------------------------------
// PDF export
// ---------------------------------------------------------------------------

function formatVnd(amount: number): string {
  return amount.toLocaleString('vi-VN') + ' VND';
}

function formatDate(d: Date | string | null | undefined): string {
  if (!d) return 'N/A';
  return new Date(d).toLocaleDateString('vi-VN');
}

/**
 * GET /businesses/:businessId/tax-periods/:periodId/summary/pdf
 *
 * Streams a PDF with the full quarterly tax declaration summary.
 */
export async function exportTaxSummaryPdf(req: Request, res: Response, next: NextFunction): Promise<void> {
  try {
    const { businessId, periodId } = req.params as { businessId: string; periodId: string };

    const [period, business] = await Promise.all([
      prisma.taxPeriod.findFirst({
        where: { id: periodId, businessProfileId: businessId },
        include: {
          vatRecord: true,
          pitRecord: true,
          transactions: { select: { type: true, totalAmount: true, vatAmount: true } },
        },
      }),
      prisma.businessProfile.findUnique({ where: { id: businessId } }),
    ]);

    if (!period) {
      const err: AppError = new Error('Tax period not found');
      err.statusCode = 404;
      return next(err);
    }
    if (!business) {
      const err: AppError = new Error('Business not found');
      err.statusCode = 404;
      return next(err);
    }

    const revenueTransactions = period.transactions.filter((t) => t.type === 'REVENUE');
    const totalVatCollected = revenueTransactions.reduce((s, t) => s + Number(t.vatAmount), 0);
    const totalTaxPayable =
      period.vatRecord && period.pitRecord
        ? Number(period.vatRecord.payableVatAmount) + Number(period.pitRecord.pitAmount)
        : null;

    // Period label
    let periodLabel = `${period.type} ${period.year}`;
    if (period.quarter) periodLabel = `Q${period.quarter}/${period.year}`;
    else if (period.month) periodLabel = `Tháng ${period.month}/${period.year}`;

    const doc = new PDFDocument({ margin: 50, size: 'A4' });

    const filename = `tax-summary-${periodId}.pdf`;
    res.setHeader('Content-Type', 'application/pdf');
    res.setHeader('Content-Disposition', `attachment; filename="${filename}"`);
    doc.pipe(res);

    // -----------------------------------------------------------------------
    // Header
    // -----------------------------------------------------------------------
    doc
      .fontSize(18)
      .font('Helvetica-Bold')
      .text('BAO CAO THUE QUY / TAX SUMMARY REPORT', { align: 'center' })
      .moveDown(0.3);

    doc
      .fontSize(11)
      .font('Helvetica')
      .text(`Ky tinh thue / Tax Period: ${periodLabel}`, { align: 'center' })
      .text(`Tu ngay / From: ${formatDate(period.startDate)}   Den ngay / To: ${formatDate(period.endDate)}`, { align: 'center' })
      .moveDown(1);

    // -----------------------------------------------------------------------
    // Business info
    // -----------------------------------------------------------------------
    doc.fontSize(13).font('Helvetica-Bold').text('1. Thong tin Ho kinh doanh / Business Information').moveDown(0.3);
    doc.fontSize(10).font('Helvetica');

    const bizRows: [string, string][] = [
      ['Ten Ho KD / Business Name:', business.businessName],
      ['Chu Ho / Owner:', business.ownerName],
      ['Ma so thue / Tax Code:', business.taxCode],
      ['Dia chi / Address:', business.address],
      ['Loai nganh nghe / Business Type:', business.businessType],
      ['Phuong phap tinh thue GTGT / VAT Method:', business.vatMethod],
    ];

    for (const [label, value] of bizRows) {
      doc.text(`${label}  ${value}`);
    }
    doc.moveDown(1);

    // -----------------------------------------------------------------------
    // Financial summary
    // -----------------------------------------------------------------------
    doc.fontSize(13).font('Helvetica-Bold').text('2. Tom tat tai chinh / Financial Summary').moveDown(0.3);
    doc.fontSize(10).font('Helvetica');

    const finRows: [string, string][] = [
      ['Tong doanh thu / Total Revenue:', formatVnd(Number(period.totalRevenue))],
      ['Tong chi phi / Total Expense:', formatVnd(Number(period.totalExpense))],
      ['Thu nhap rong / Net Income:', formatVnd(Number(period.netIncome))],
      ['Tong so giao dich / Transaction Count:', String(period.transactions.length)],
      ['Tong thue GTGT da thu / Total VAT Collected:', formatVnd(totalVatCollected)],
    ];

    for (const [label, value] of finRows) {
      doc.text(`${label}  ${value}`);
    }
    doc.moveDown(1);

    // -----------------------------------------------------------------------
    // VAT declaration
    // -----------------------------------------------------------------------
    doc.fontSize(13).font('Helvetica-Bold').text('3. Khai bao thue GTGT / VAT Declaration').moveDown(0.3);
    doc.fontSize(10).font('Helvetica');

    if (period.vatRecord) {
      const vr = period.vatRecord;
      const vatRows: [string, string][] = [
        ['Tong doanh thu / Total Revenue:', formatVnd(Number(vr.totalRevenue))],
        ['Doanh thu chiu thue / Taxable Revenue:', formatVnd(Number(vr.taxableRevenue))],
        ['Thue suat GTGT / VAT Rate:', `${Number(vr.vatRate)}%`],
        ['So thue GTGT / VAT Amount:', formatVnd(Number(vr.vatAmount))],
        ['GTGT dau vao / Input VAT:', formatVnd(Number(vr.inputVatAmount))],
        ['So thue GTGT phai nop / VAT Payable:', formatVnd(Number(vr.payableVatAmount))],
        ['Han nop / Due Date:', formatDate(vr.dueDate)],
        ['Da nop / Filed At:', vr.filedAt ? formatDate(vr.filedAt) : 'Chua nop / Not Filed'],
      ];
      for (const [label, value] of vatRows) {
        doc.text(`${label}  ${value}`);
      }
    } else {
      doc.text('Chua co du lieu / No VAT declaration calculated yet.');
    }
    doc.moveDown(1);

    // -----------------------------------------------------------------------
    // PIT declaration
    // -----------------------------------------------------------------------
    doc.fontSize(13).font('Helvetica-Bold').text('4. Khai bao thue TNCN / PIT Declaration').moveDown(0.3);
    doc.fontSize(10).font('Helvetica');

    if (period.pitRecord) {
      const pr = period.pitRecord;
      const pitRows: [string, string][] = [
        ['Tong doanh thu / Gross Revenue:', formatVnd(Number(pr.grossRevenue))],
        ['Ti le chi phi / Expense Deduction Rate:', `${Number(pr.expenseDeductionRate)}%`],
        ['Chi phi duoc tru / Deductible Expenses:', formatVnd(Number(pr.deductibleExpenses))],
        ['Thu nhap chiu thue / Taxable Income:', formatVnd(Number(pr.taxableIncome))],
        ['Thue suat TNCN / PIT Rate:', `${Number(pr.pitRate)}%`],
        ['So thue TNCN / PIT Amount:', formatVnd(Number(pr.pitAmount))],
        ['Han nop / Due Date:', formatDate(pr.dueDate)],
        ['Da nop / Filed At:', pr.filedAt ? formatDate(pr.filedAt) : 'Chua nop / Not Filed'],
      ];
      for (const [label, value] of pitRows) {
        doc.text(`${label}  ${value}`);
      }
    } else {
      doc.text('Chua co du lieu / No PIT declaration calculated yet.');
    }
    doc.moveDown(1);

    // -----------------------------------------------------------------------
    // Total tax payable
    // -----------------------------------------------------------------------
    doc.fontSize(13).font('Helvetica-Bold').text('5. Tong thue phai nop / Total Tax Payable').moveDown(0.3);
    doc.fontSize(11).font('Helvetica-Bold');

    if (totalTaxPayable !== null) {
      doc.text(`Tong cong / Total: ${formatVnd(totalTaxPayable)}`);
    } else {
      doc.font('Helvetica').text('Chua tinh toan / Not yet calculated. Run /calculate first.');
    }

    doc.moveDown(2);

    // -----------------------------------------------------------------------
    // Footer
    // -----------------------------------------------------------------------
    doc
      .fontSize(8)
      .font('Helvetica')
      .fillColor('gray')
      .text(
        `Bao cao nay duoc tao tu dong boi He thong Ke toan Ho Kinh Doanh. / Generated automatically by HKD Accounting System.`,
        { align: 'center' },
      )
      .text(`Ngay in / Printed: ${new Date().toLocaleString('vi-VN')}`, { align: 'center' });

    doc.end();
  } catch (err) {
    next(err);
  }
}
