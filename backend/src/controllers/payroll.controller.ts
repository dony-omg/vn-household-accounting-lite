/**
 * Payroll Controller — Epic E
 *
 * Employee CRUD:
 *   GET    /payroll/employees?businessProfileId=
 *   POST   /payroll/employees
 *   GET    /payroll/employees/:id
 *   PATCH  /payroll/employees/:id
 *   DELETE /payroll/employees/:id  (soft-delete)
 *
 * Payroll runs:
 *   POST   /payroll/runs              — Create & calculate payroll run
 *   GET    /payroll/runs?businessProfileId=&year=&month=
 *   GET    /payroll/runs/:runId
 *   PATCH  /payroll/runs/:runId       — Confirm run (posts ledger entry)
 *
 * Payslips & exports:
 *   GET    /payroll/runs/:runId/payslip/:employeeId   — PDF payslip
 *   GET    /payroll/runs/:runId/social-insurance       — SI summary CSV
 */

import { Request, Response, NextFunction } from 'express';
import prisma from '../config/database';
import { calculatePayroll } from '../services/payroll/calculator';
import type { AppError } from '../middleware/errorHandler';
import PDFDocument from 'pdfkit';

function requireBizId(req: Request, next: NextFunction): string | null {
  const id = (req.query.businessProfileId ?? req.body?.businessProfileId) as string | undefined;
  if (!id) { const err: AppError = new Error('businessProfileId is required'); err.statusCode = 400; next(err); return null; }
  return id;
}

// ===========================================================================
// Employees
// ===========================================================================

export async function listEmployees(req: Request, res: Response, next: NextFunction): Promise<void> {
  try {
    const businessProfileId = requireBizId(req, next);
    if (!businessProfileId) return;

    const { page = '1', limit = '50' } = req.query as { page?: string; limit?: string };
    const pageNum = Math.max(1, parseInt(page, 10));
    const limitNum = Math.min(200, Math.max(1, parseInt(limit, 10)));

    const where = { businessProfileId, isActive: true };
    const [data, total] = await Promise.all([
      (prisma as any).employee.findMany({ where, orderBy: { fullName: 'asc' }, skip: (pageNum - 1) * limitNum, take: limitNum }),
      (prisma as any).employee.count({ where }),
    ]);

    res.json({ data, pagination: { page: pageNum, limit: limitNum, total, totalPages: Math.ceil(total / limitNum) } });
  } catch (err) { next(err); }
}

export async function createEmployee(req: Request, res: Response, next: NextFunction): Promise<void> {
  try {
    const { businessProfileId, fullName, nationalId, role, baseSalary, startDate, numDependents, notes } = req.body as {
      businessProfileId?: string; fullName?: string; nationalId?: string; role?: string;
      baseSalary?: number; startDate?: string; numDependents?: number; notes?: string;
    };

    if (!businessProfileId || !fullName || baseSalary === undefined || !startDate) {
      const err: AppError = new Error('businessProfileId, fullName, baseSalary, startDate are required');
      err.statusCode = 400;
      return next(err);
    }

    const employee = await (prisma as any).employee.create({
      data: {
        businessProfileId, fullName, nationalId, role,
        baseSalary, startDate: new Date(startDate),
        numDependents: numDependents ?? 0, notes,
      },
    });

    res.status(201).json(employee);
  } catch (err) { next(err); }
}

export async function getEmployee(req: Request, res: Response, next: NextFunction): Promise<void> {
  try {
    const { id } = req.params as { id: string };
    const emp = await (prisma as any).employee.findUnique({ where: { id } });
    if (!emp) { const err: AppError = new Error('Employee not found'); err.statusCode = 404; return next(err); }
    res.json(emp);
  } catch (err) { next(err); }
}

export async function updateEmployee(req: Request, res: Response, next: NextFunction): Promise<void> {
  try {
    const { id } = req.params as { id: string };
    const existing = await (prisma as any).employee.findUnique({ where: { id } });
    if (!existing) { const err: AppError = new Error('Employee not found'); err.statusCode = 404; return next(err); }
    const { fullName, nationalId, role, baseSalary, numDependents, notes, isActive } = req.body;
    const updated = await (prisma as any).employee.update({ where: { id }, data: { fullName, nationalId, role, baseSalary, numDependents, notes, isActive } });
    res.json(updated);
  } catch (err) { next(err); }
}

export async function deleteEmployee(req: Request, res: Response, next: NextFunction): Promise<void> {
  try {
    const { id } = req.params as { id: string };
    const existing = await (prisma as any).employee.findUnique({ where: { id } });
    if (!existing) { const err: AppError = new Error('Employee not found'); err.statusCode = 404; return next(err); }
    await (prisma as any).employee.update({ where: { id }, data: { isActive: false } });
    res.status(204).end();
  } catch (err) { next(err); }
}

// ===========================================================================
// Payroll Runs
// ===========================================================================

export async function createPayrollRun(req: Request, res: Response, next: NextFunction): Promise<void> {
  try {
    const { businessProfileId, year, month, totalDays = 26, overrides = {} } = req.body as {
      businessProfileId?: string;
      year?: number;
      month?: number;
      totalDays?: number;
      overrides?: Record<string, { workedDays?: number }>;
    };

    if (!businessProfileId || !year || !month) {
      const err: AppError = new Error('businessProfileId, year, month are required');
      err.statusCode = 400;
      return next(err);
    }
    if (month < 1 || month > 12) {
      const err: AppError = new Error('month must be 1-12');
      err.statusCode = 400;
      return next(err);
    }

    // Check for existing run
    const existing = await (prisma as any).payrollRun.findUnique({
      where: { businessProfileId_year_month: { businessProfileId, year, month } },
    });
    if (existing) {
      const err: AppError = new Error(`Payroll run for ${year}/${month} already exists`);
      err.statusCode = 409;
      return next(err);
    }

    const employees = await (prisma as any).employee.findMany({
      where: { businessProfileId, isActive: true },
    });

    if (employees.length === 0) {
      const err: AppError = new Error('No active employees found');
      err.statusCode = 422;
      return next(err);
    }

    const entries = employees.map((emp: { id: string; baseSalary: { toString(): string }; numDependents: number }) => {
      const empOverride = overrides[emp.id] ?? {};
      const workedDays = empOverride.workedDays ?? totalDays;
      const result = calculatePayroll({
        baseSalary: parseFloat(emp.baseSalary.toString()),
        numDependents: emp.numDependents,
        workedDays,
        totalDays,
      });
      return { employeeId: emp.id, workedDays, totalDays, ...result };
    });

    const totals = entries.reduce(
      (acc: { totalGross: number; totalNet: number; totalBhxh: number; totalBhyt: number; totalBhtn: number; totalPit: number }, e: { grossSalary: number; netSalary: number; bhxhEmployee: number; bhytEmployee: number; bhtnEmployee: number; pitAmount: number }) => ({
        totalGross: acc.totalGross + e.grossSalary,
        totalNet: acc.totalNet + e.netSalary,
        totalBhxh: acc.totalBhxh + e.bhxhEmployee,
        totalBhyt: acc.totalBhyt + e.bhytEmployee,
        totalBhtn: acc.totalBhtn + e.bhtnEmployee,
        totalPit: acc.totalPit + e.pitAmount,
      }),
      { totalGross: 0, totalNet: 0, totalBhxh: 0, totalBhyt: 0, totalBhtn: 0, totalPit: 0 },
    );

    const run = await (prisma as any).$transaction(async (tx: typeof prisma) => {
      const r = await (tx as any).payrollRun.create({
        data: { businessProfileId, year, month, ...totals },
      });

      await (tx as any).payrollEntry.createMany({
        data: entries.map((e: { employeeId: string; workedDays: number; totalDays: number; grossSalary: number; bhxhEmployee: number; bhytEmployee: number; bhtnEmployee: number; personalDeduction: number; dependentDeduction: number; taxableIncome: number; pitAmount: number; netSalary: number }) => ({
          payrollRunId: r.id,
          employeeId: e.employeeId,
          grossSalary: e.grossSalary,
          workedDays: e.workedDays,
          totalDays: e.totalDays,
          bhxhEmployee: e.bhxhEmployee,
          bhytEmployee: e.bhytEmployee,
          bhtnEmployee: e.bhtnEmployee,
          personalDeduction: e.personalDeduction,
          dependentDeduction: e.dependentDeduction,
          taxableIncome: e.taxableIncome,
          pitAmount: e.pitAmount,
          netSalary: e.netSalary,
        })),
      });

      return r;
    });

    const runWithEntries = await (prisma as any).payrollRun.findUnique({
      where: { id: run.id },
      include: { entries: { include: { employee: { select: { fullName: true, role: true } } } } },
    });

    res.status(201).json(runWithEntries);
  } catch (err) { next(err); }
}

export async function listPayrollRuns(req: Request, res: Response, next: NextFunction): Promise<void> {
  try {
    const businessProfileId = requireBizId(req, next);
    if (!businessProfileId) return;

    const { year, month } = req.query as { year?: string; month?: string };
    const where = {
      businessProfileId,
      ...(year && { year: parseInt(year, 10) }),
      ...(month && { month: parseInt(month, 10) }),
    };

    const runs = await (prisma as any).payrollRun.findMany({ where, orderBy: [{ year: 'desc' }, { month: 'desc' }] });
    res.json(runs);
  } catch (err) { next(err); }
}

export async function getPayrollRun(req: Request, res: Response, next: NextFunction): Promise<void> {
  try {
    const { runId } = req.params as { runId: string };
    const run = await (prisma as any).payrollRun.findUnique({
      where: { id: runId },
      include: { entries: { include: { employee: { select: { fullName: true, role: true } } } } },
    });
    if (!run) { const err: AppError = new Error('Payroll run not found'); err.statusCode = 404; return next(err); }
    res.json(run);
  } catch (err) { next(err); }
}

export async function confirmPayrollRun(req: Request, res: Response, next: NextFunction): Promise<void> {
  try {
    const { runId } = req.params as { runId: string };
    const run = await (prisma as any).payrollRun.findUnique({ where: { id: runId }, include: { entries: true } });
    if (!run) { const err: AppError = new Error('Payroll run not found'); err.statusCode = 404; return next(err); }
    if (run.status !== 'DRAFT') {
      const err: AppError = new Error('Only DRAFT runs can be confirmed');
      err.statusCode = 422;
      return next(err);
    }

    const updated = await (prisma as any).payrollRun.update({ where: { id: runId }, data: { status: 'CONFIRMED' } });
    res.json(updated);
  } catch (err) { next(err); }
}

// ===========================================================================
// Payslip PDF
// ===========================================================================

export async function getPayslip(req: Request, res: Response, next: NextFunction): Promise<void> {
  try {
    const { runId, employeeId } = req.params as { runId: string; employeeId: string };

    const entry = await (prisma as any).payrollEntry.findFirst({
      where: { payrollRunId: runId, employeeId },
      include: {
        employee: { include: { businessProfile: { select: { businessName: true, taxCode: true } } } },
        payrollRun: { select: { year: true, month: true } },
      },
    });

    if (!entry) { const err: AppError = new Error('Payslip not found'); err.statusCode = 404; return next(err); }

    const { employee, payrollRun } = entry;
    const bizName = employee.businessProfile.businessName;
    const monthLabel = `${payrollRun.month.toString().padStart(2, '0')}/${payrollRun.year}`;

    res.setHeader('Content-Type', 'application/pdf');
    res.setHeader('Content-Disposition', `attachment; filename="payslip-${employeeId}-${payrollRun.year}${payrollRun.month}.pdf"`);

    const doc = new PDFDocument({ margin: 50 });
    doc.pipe(res);

    const fmt = (n: number | { toString(): string }) => Math.round(parseFloat(n.toString())).toLocaleString('vi-VN');

    doc.fontSize(14).text(`PHIẾU LƯƠNG — ${monthLabel}`, { align: 'center' });
    doc.fontSize(10).text(`${bizName}`, { align: 'center' });
    doc.moveDown();

    doc.fontSize(11).text(`Nhân viên: ${employee.fullName}`);
    if (employee.role) doc.text(`Chức vụ: ${employee.role}`);
    doc.moveDown(0.5);

    doc.text(`Lương cơ bản: ${fmt(entry.grossSalary)} VND`);
    doc.text(`BHXH (8%): -${fmt(entry.bhxhEmployee)} VND`);
    doc.text(`BHYT (1.5%): -${fmt(entry.bhytEmployee)} VND`);
    doc.text(`BHTN (1%): -${fmt(entry.bhtnEmployee)} VND`);
    doc.text(`Giảm trừ bản thân: -${fmt(entry.personalDeduction)} VND`);
    doc.text(`Giảm trừ người phụ thuộc: -${fmt(entry.dependentDeduction)} VND`);
    doc.text(`Thu nhập chịu thuế: ${fmt(entry.taxableIncome)} VND`);
    doc.text(`Thuế TNCN: -${fmt(entry.pitAmount)} VND`);
    doc.moveDown(0.5);
    doc.fontSize(12).text(`LƯƠNG THỰC NHẬN: ${fmt(entry.netSalary)} VND`, { underline: true });

    doc.end();
  } catch (err) { next(err); }
}

// ===========================================================================
// Social Insurance Summary CSV
// ===========================================================================

export async function getSocialInsuranceSummary(req: Request, res: Response, next: NextFunction): Promise<void> {
  try {
    const { runId } = req.params as { runId: string };

    const run = await (prisma as any).payrollRun.findUnique({
      where: { id: runId },
      include: {
        entries: {
          include: { employee: { select: { fullName: true, nationalId: true, role: true } } },
        },
      },
    });

    if (!run) { const err: AppError = new Error('Payroll run not found'); err.statusCode = 404; return next(err); }

    res.setHeader('Content-Type', 'text/csv; charset=utf-8');
    res.setHeader('Content-Disposition', `attachment; filename="si-summary-${run.year}${run.month}.csv"`);

    const lines = [
      'Nhân viên,CCCD,Chức vụ,Lương cơ bản,BHXH nhân viên,BHYT nhân viên,BHTN nhân viên,BHXH doanh nghiệp,BHYT doanh nghiệp,BHTN doanh nghiệp',
      ...run.entries.map((e: {
        employee: { fullName: string; nationalId?: string; role?: string };
        grossSalary: { toString(): string };
        bhxhEmployee: { toString(): string };
        bhytEmployee: { toString(): string };
        bhtnEmployee: { toString(): string };
      }) => {
        const gross = parseFloat(e.grossSalary.toString());
        const bhxh = parseFloat(e.bhxhEmployee.toString());
        const bhyt = parseFloat(e.bhytEmployee.toString());
        const bhtn = parseFloat(e.bhtnEmployee.toString());
        // Employer is 17/8 * employee BHXH, 3/1.5 * employee BHYT, 1/1 * BHTN
        const bhxhEr = Math.round(bhxh * (17 / 8));
        const bhytEr = Math.round(bhyt * 2);
        const bhtnEr = bhtn;
        return `"${e.employee.fullName}","${e.employee.nationalId ?? ''}","${e.employee.role ?? ''}",${Math.round(gross)},${Math.round(bhxh)},${Math.round(bhyt)},${Math.round(bhtn)},${bhxhEr},${bhytEr},${bhtnEr}`;
      }),
    ];

    res.send(lines.join('\r\n'));
  } catch (err) { next(err); }
}
