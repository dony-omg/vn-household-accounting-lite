/**
 * CRM Controller — Epic D
 *
 * Customer CRUD:
 *   GET    /crm/customers?businessProfileId=&sort=debt_desc&page=&limit=
 *   POST   /crm/customers
 *   GET    /crm/customers/:id
 *   PATCH  /crm/customers/:id
 *   DELETE /crm/customers/:id
 *   GET    /crm/customers/:id/aging      — AR aging for specific customer
 *   GET    /crm/customers/:id/reminder   — Generate WhatsApp/Zalo reminder draft
 *   POST   /crm/customers/import         — CSV bulk import
 *
 * Supplier CRUD (same shape):
 *   GET    /crm/suppliers?businessProfileId=&page=&limit=
 *   POST   /crm/suppliers
 *   GET    /crm/suppliers/:id
 *   PATCH  /crm/suppliers/:id
 *   DELETE /crm/suppliers/:id
 *
 * Aging reports:
 *   GET    /crm/aging/ar?businessProfileId=   — Accounts Receivable aging
 *   GET    /crm/aging/ap?businessProfileId=   — Accounts Payable aging
 */

import { Request, Response, NextFunction } from 'express';
import prisma from '../config/database';
import { computeAgingBuckets, generateReminderMessage } from '../services/crm/aging';
import { parseCsv } from '../services/bank/csv.utils';
import type { AppError } from '../middleware/errorHandler';

// ---------------------------------------------------------------------------
// Helpers
// ---------------------------------------------------------------------------
function requireBizId(req: Request, next: NextFunction): string | null {
  const id = (req.query.businessProfileId ?? req.body?.businessProfileId) as string | undefined;
  if (!id) {
    const err: AppError = new Error('businessProfileId is required');
    err.statusCode = 400;
    next(err);
    return null;
  }
  return id;
}

// ===========================================================================
// Customers
// ===========================================================================

export async function listCustomers(req: Request, res: Response, next: NextFunction): Promise<void> {
  try {
    const businessProfileId = requireBizId(req, next);
    if (!businessProfileId) return;

    const { sort, page = '1', limit = '50', q } = req.query as {
      sort?: string;
      page?: string;
      limit?: string;
      q?: string;
    };

    const pageNum = Math.max(1, parseInt(page, 10));
    const limitNum = Math.min(200, Math.max(1, parseInt(limit, 10)));

    const where = {
      businessProfileId,
      isActive: true,
      ...(q && { name: { contains: q, mode: 'insensitive' as const } }),
    };

    const orderBy =
      sort === 'debt_desc'
        ? { outstandingDebt: 'desc' as const }
        : { name: 'asc' as const };

    const [data, total] = await Promise.all([
      (prisma as any).customer.findMany({
        where,
        orderBy,
        skip: (pageNum - 1) * limitNum,
        take: limitNum,
      }),
      (prisma as any).customer.count({ where }),
    ]);

    res.json({ data, pagination: { page: pageNum, limit: limitNum, total, totalPages: Math.ceil(total / limitNum) } });
  } catch (err) { next(err); }
}

export async function createCustomer(req: Request, res: Response, next: NextFunction): Promise<void> {
  try {
    const { businessProfileId, name, taxCode, phone, email, address, creditLimit, paymentTermDays, notes } = req.body as {
      businessProfileId?: string;
      name?: string;
      taxCode?: string;
      phone?: string;
      email?: string;
      address?: string;
      creditLimit?: number;
      paymentTermDays?: number;
      notes?: string;
    };

    if (!businessProfileId || !name) {
      const err: AppError = new Error('businessProfileId and name are required');
      err.statusCode = 400;
      return next(err);
    }

    const customer = await (prisma as any).customer.create({
      data: { businessProfileId, name, taxCode, phone, email, address, creditLimit, paymentTermDays: paymentTermDays ?? 30, notes },
    });

    res.status(201).json(customer);
  } catch (err) { next(err); }
}

export async function getCustomer(req: Request, res: Response, next: NextFunction): Promise<void> {
  try {
    const { id } = req.params as { id: string };
    const customer = await (prisma as any).customer.findUnique({ where: { id } });
    if (!customer) { const err: AppError = new Error('Customer not found'); err.statusCode = 404; return next(err); }
    res.json(customer);
  } catch (err) { next(err); }
}

export async function updateCustomer(req: Request, res: Response, next: NextFunction): Promise<void> {
  try {
    const { id } = req.params as { id: string };
    const existing = await (prisma as any).customer.findUnique({ where: { id } });
    if (!existing) { const err: AppError = new Error('Customer not found'); err.statusCode = 404; return next(err); }

    const { name, taxCode, phone, email, address, creditLimit, paymentTermDays, notes, isActive } = req.body;
    const updated = await (prisma as any).customer.update({
      where: { id },
      data: { name, taxCode, phone, email, address, creditLimit, paymentTermDays, notes, isActive },
    });
    res.json(updated);
  } catch (err) { next(err); }
}

export async function deleteCustomer(req: Request, res: Response, next: NextFunction): Promise<void> {
  try {
    const { id } = req.params as { id: string };
    const existing = await (prisma as any).customer.findUnique({ where: { id } });
    if (!existing) { const err: AppError = new Error('Customer not found'); err.statusCode = 404; return next(err); }
    await (prisma as any).customer.update({ where: { id }, data: { isActive: false } });
    res.status(204).end();
  } catch (err) { next(err); }
}

export async function getCustomerAging(req: Request, res: Response, next: NextFunction): Promise<void> {
  try {
    const { id } = req.params as { id: string };
    const customer = await (prisma as any).customer.findUnique({
      where: { id },
      include: {
        transactions: {
          where: { isPaid: false, type: 'REVENUE' },
          select: { dueDate: true, totalAmount: true, isPaid: true },
        },
      },
    });
    if (!customer) { const err: AppError = new Error('Customer not found'); err.statusCode = 404; return next(err); }

    const txns = customer.transactions.map((t: { dueDate: Date | null; totalAmount: { toString(): string }; isPaid: boolean }) => ({
      dueDate: t.dueDate,
      amount: parseFloat(t.totalAmount.toString()),
      isPaid: t.isPaid,
    }));

    const aging = computeAgingBuckets(txns);
    res.json({ customerId: id, customerName: customer.name, aging });
  } catch (err) { next(err); }
}

export async function getCustomerReminder(req: Request, res: Response, next: NextFunction): Promise<void> {
  try {
    const { id } = req.params as { id: string };
    const customer = await (prisma as any).customer.findUnique({
      where: { id },
      include: {
        businessProfile: { select: { businessName: true } },
        transactions: {
          where: { isPaid: false, type: 'REVENUE' },
          select: { dueDate: true, totalAmount: true },
          orderBy: { dueDate: 'asc' },
        },
      },
    });
    if (!customer) { const err: AppError = new Error('Customer not found'); err.statusCode = 404; return next(err); }

    const outstanding = customer.transactions.reduce(
      (sum: number, t: { totalAmount: { toString(): string } }) => sum + parseFloat(t.totalAmount.toString()), 0,
    );
    const oldestDue = customer.transactions[0]?.dueDate ?? null;

    const message = generateReminderMessage({
      customerName: customer.name,
      outstandingAmount: Math.round(outstanding),
      oldestDueDate: oldestDue,
      businessName: customer.businessProfile.businessName,
    });

    res.json({ customerId: id, customerName: customer.name, outstandingAmount: Math.round(outstanding), message });
  } catch (err) { next(err); }
}

export async function importCustomers(req: Request, res: Response, next: NextFunction): Promise<void> {
  try {
    const { businessProfileId, csvContent } = req.body as { businessProfileId?: string; csvContent?: string };
    if (!businessProfileId || !csvContent) {
      const err: AppError = new Error('businessProfileId and csvContent are required');
      err.statusCode = 400;
      return next(err);
    }

    const rows = parseCsv(csvContent);
    if (rows.length < 2) { res.json({ imported: 0 }); return; }

    // Expected CSV: name,taxCode,phone,email,address,creditLimit,paymentTermDays
    const dataRows = rows.slice(1).slice(0, 1000); // max 1000 records
    let imported = 0;

    for (const row of dataRows) {
      const [name, taxCode, phone, email, address, creditLimit, paymentTermDays] = row;
      if (!name) continue;
      try {
        await (prisma as any).customer.create({
          data: {
            businessProfileId,
            name: name.trim(),
            taxCode: taxCode?.trim() || null,
            phone: phone?.trim() || null,
            email: email?.trim() || null,
            address: address?.trim() || null,
            creditLimit: creditLimit ? parseFloat(creditLimit) : null,
            paymentTermDays: paymentTermDays ? parseInt(paymentTermDays, 10) : 30,
          },
        });
        imported++;
      } catch { continue; }
    }

    res.json({ imported, total: dataRows.length });
  } catch (err) { next(err); }
}

// ===========================================================================
// Suppliers
// ===========================================================================

export async function listSuppliers(req: Request, res: Response, next: NextFunction): Promise<void> {
  try {
    const businessProfileId = requireBizId(req, next);
    if (!businessProfileId) return;

    const { page = '1', limit = '50', q } = req.query as { page?: string; limit?: string; q?: string };
    const pageNum = Math.max(1, parseInt(page, 10));
    const limitNum = Math.min(200, Math.max(1, parseInt(limit, 10)));

    const where = {
      businessProfileId,
      isActive: true,
      ...(q && { name: { contains: q, mode: 'insensitive' as const } }),
    };

    const [data, total] = await Promise.all([
      (prisma as any).supplier.findMany({ where, orderBy: { name: 'asc' as const }, skip: (pageNum - 1) * limitNum, take: limitNum }),
      (prisma as any).supplier.count({ where }),
    ]);

    res.json({ data, pagination: { page: pageNum, limit: limitNum, total, totalPages: Math.ceil(total / limitNum) } });
  } catch (err) { next(err); }
}

export async function createSupplier(req: Request, res: Response, next: NextFunction): Promise<void> {
  try {
    const { businessProfileId, name, taxCode, phone, email, address, creditTermDays, notes } = req.body as {
      businessProfileId?: string; name?: string; taxCode?: string; phone?: string;
      email?: string; address?: string; creditTermDays?: number; notes?: string;
    };

    if (!businessProfileId || !name) {
      const err: AppError = new Error('businessProfileId and name are required');
      err.statusCode = 400;
      return next(err);
    }

    const supplier = await (prisma as any).supplier.create({
      data: { businessProfileId, name, taxCode, phone, email, address, creditTermDays: creditTermDays ?? 30, notes },
    });
    res.status(201).json(supplier);
  } catch (err) { next(err); }
}

export async function getSupplier(req: Request, res: Response, next: NextFunction): Promise<void> {
  try {
    const { id } = req.params as { id: string };
    const supplier = await (prisma as any).supplier.findUnique({ where: { id } });
    if (!supplier) { const err: AppError = new Error('Supplier not found'); err.statusCode = 404; return next(err); }
    res.json(supplier);
  } catch (err) { next(err); }
}

export async function updateSupplier(req: Request, res: Response, next: NextFunction): Promise<void> {
  try {
    const { id } = req.params as { id: string };
    const existing = await (prisma as any).supplier.findUnique({ where: { id } });
    if (!existing) { const err: AppError = new Error('Supplier not found'); err.statusCode = 404; return next(err); }
    const updated = await (prisma as any).supplier.update({ where: { id }, data: req.body });
    res.json(updated);
  } catch (err) { next(err); }
}

export async function deleteSupplier(req: Request, res: Response, next: NextFunction): Promise<void> {
  try {
    const { id } = req.params as { id: string };
    const existing = await (prisma as any).supplier.findUnique({ where: { id } });
    if (!existing) { const err: AppError = new Error('Supplier not found'); err.statusCode = 404; return next(err); }
    await (prisma as any).supplier.update({ where: { id }, data: { isActive: false } });
    res.status(204).end();
  } catch (err) { next(err); }
}

// ===========================================================================
// Aging reports (aggregate)
// ===========================================================================

export async function getArAging(req: Request, res: Response, next: NextFunction): Promise<void> {
  try {
    const businessProfileId = requireBizId(req, next);
    if (!businessProfileId) return;

    const customers = await (prisma as any).customer.findMany({
      where: { businessProfileId, isActive: true },
      include: {
        transactions: {
          where: { isPaid: false, type: 'REVENUE' },
          select: { dueDate: true, totalAmount: true, isPaid: true },
        },
      },
    });

    const rows = customers
      .map((c: { id: string; name: string; transactions: Array<{ dueDate: Date | null; totalAmount: { toString(): string }; isPaid: boolean }> }) => {
        const txns = c.transactions.map((t) => ({
          dueDate: t.dueDate,
          amount: parseFloat(t.totalAmount.toString()),
          isPaid: t.isPaid,
        }));
        const aging = computeAgingBuckets(txns);
        return { customerId: c.id, customerName: c.name, aging };
      })
      .filter((r: { aging: { total: number } }) => r.aging.total > 0);

    const totals = rows.reduce(
      (acc: { current: number; days30: number; days60: number; days90plus: number; total: number }, r: { aging: { current: number; days30: number; days60: number; days90plus: number; total: number } }) => ({
        current: acc.current + r.aging.current,
        days30: acc.days30 + r.aging.days30,
        days60: acc.days60 + r.aging.days60,
        days90plus: acc.days90plus + r.aging.days90plus,
        total: acc.total + r.aging.total,
      }),
      { current: 0, days30: 0, days60: 0, days90plus: 0, total: 0 },
    );

    res.json({ customers: rows, totals });
  } catch (err) { next(err); }
}

export async function getApAging(req: Request, res: Response, next: NextFunction): Promise<void> {
  try {
    const businessProfileId = requireBizId(req, next);
    if (!businessProfileId) return;

    const suppliers = await (prisma as any).supplier.findMany({
      where: { businessProfileId, isActive: true },
      include: {
        transactions: {
          where: { isPaid: false, type: 'EXPENSE' },
          select: { dueDate: true, totalAmount: true, isPaid: true },
        },
      },
    });

    const rows = suppliers
      .map((s: { id: string; name: string; transactions: Array<{ dueDate: Date | null; totalAmount: { toString(): string }; isPaid: boolean }> }) => {
        const txns = s.transactions.map((t) => ({
          dueDate: t.dueDate,
          amount: parseFloat(t.totalAmount.toString()),
          isPaid: t.isPaid,
        }));
        const aging = computeAgingBuckets(txns);
        return { supplierId: s.id, supplierName: s.name, aging };
      })
      .filter((r: { aging: { total: number } }) => r.aging.total > 0);

    const totals = rows.reduce(
      (acc: { current: number; days30: number; days60: number; days90plus: number; total: number }, r: { aging: { current: number; days30: number; days60: number; days90plus: number; total: number } }) => ({
        current: acc.current + r.aging.current,
        days30: acc.days30 + r.aging.days30,
        days60: acc.days60 + r.aging.days60,
        days90plus: acc.days90plus + r.aging.days90plus,
        total: acc.total + r.aging.total,
      }),
      { current: 0, days30: 0, days60: 0, days90plus: 0, total: 0 },
    );

    res.json({ suppliers: rows, totals });
  } catch (err) { next(err); }
}
