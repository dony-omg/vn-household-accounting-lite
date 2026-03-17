/**
 * Location Controller — Epic G (DEE-58)
 *
 * GET    /locations?businessProfileId=          — List locations
 * POST   /locations                             — Create location
 * GET    /locations/:id                         — Get location detail
 * PATCH  /locations/:id                         — Update location
 * DELETE /locations/:id                         — Deactivate location
 *
 * POST   /locations/:id/transfers               — Create stock transfer between locations
 * GET    /locations/:id/transfers               — List transfers for a location
 *
 * GET    /locations/consolidated-report?businessProfileId= — Consolidated P&L across all locations
 */

import { Request, Response, NextFunction } from 'express';
import prisma from '../config/database';
import type { AppError } from '../middleware/errorHandler';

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

// ---------------------------------------------------------------------------
// Locations CRUD
// ---------------------------------------------------------------------------

export async function listLocations(req: Request, res: Response, next: NextFunction): Promise<void> {
  try {
    const businessProfileId = requireBizId(req, next);
    if (!businessProfileId) return;

    const locations = await (prisma as any).location.findMany({
      where: { businessProfileId },
      orderBy: [{ isDefault: 'desc' }, { name: 'asc' }],
    });

    res.json(locations);
  } catch (err) {
    next(err);
  }
}

export async function createLocation(req: Request, res: Response, next: NextFunction): Promise<void> {
  try {
    const { businessProfileId, name, address, managerUserId, isDefault } = req.body as {
      businessProfileId?: string;
      name?: string;
      address?: string;
      managerUserId?: string;
      isDefault?: boolean;
    };

    if (!businessProfileId || !name) {
      const err: AppError = new Error('businessProfileId and name are required');
      err.statusCode = 400;
      return next(err);
    }

    // If this is set as default, unset the current default first
    if (isDefault) {
      await (prisma as any).location.updateMany({
        where: { businessProfileId, isDefault: true },
        data: { isDefault: false },
      });
    }

    const location = await (prisma as any).location.create({
      data: { businessProfileId, name, address, managerUserId, isDefault: isDefault ?? false },
    });

    res.status(201).json(location);
  } catch (err) {
    next(err);
  }
}

export async function getLocation(req: Request, res: Response, next: NextFunction): Promise<void> {
  try {
    const { id } = req.params as { id: string };
    const loc = await (prisma as any).location.findUnique({ where: { id } });
    if (!loc) {
      const err: AppError = new Error('Location not found');
      err.statusCode = 404;
      return next(err);
    }
    res.json(loc);
  } catch (err) {
    next(err);
  }
}

export async function updateLocation(req: Request, res: Response, next: NextFunction): Promise<void> {
  try {
    const { id } = req.params as { id: string };
    const existing = await (prisma as any).location.findUnique({ where: { id } });
    if (!existing) {
      const err: AppError = new Error('Location not found');
      err.statusCode = 404;
      return next(err);
    }

    const { name, address, managerUserId, status, isDefault } = req.body as {
      name?: string;
      address?: string;
      managerUserId?: string;
      status?: string;
      isDefault?: boolean;
    };

    // If setting as default, unset current default
    if (isDefault) {
      await (prisma as any).location.updateMany({
        where: { businessProfileId: existing.businessProfileId, isDefault: true, id: { not: id } },
        data: { isDefault: false },
      });
    }

    const updated = await (prisma as any).location.update({
      where: { id },
      data: { name, address, managerUserId, status, isDefault },
    });

    res.json(updated);
  } catch (err) {
    next(err);
  }
}

export async function deactivateLocation(req: Request, res: Response, next: NextFunction): Promise<void> {
  try {
    const { id } = req.params as { id: string };
    const existing = await (prisma as any).location.findUnique({ where: { id } });
    if (!existing) {
      const err: AppError = new Error('Location not found');
      err.statusCode = 404;
      return next(err);
    }
    await (prisma as any).location.update({ where: { id }, data: { status: 'INACTIVE' } });
    res.status(204).end();
  } catch (err) {
    next(err);
  }
}

// ---------------------------------------------------------------------------
// Stock Transfers
// ---------------------------------------------------------------------------

export async function createStockTransfer(req: Request, res: Response, next: NextFunction): Promise<void> {
  try {
    const { id: sourceLocationId } = req.params as { id: string };
    const {
      businessProfileId,
      destLocationId,
      inventoryItemId,
      quantity,
      unitCost,
      transferDate,
      notes,
    } = req.body as {
      businessProfileId?: string;
      destLocationId?: string;
      inventoryItemId?: string;
      quantity?: number;
      unitCost?: number;
      transferDate?: string;
      notes?: string;
    };

    if (!businessProfileId || !destLocationId || !inventoryItemId || quantity === undefined || unitCost === undefined) {
      const err: AppError = new Error(
        'businessProfileId, destLocationId, inventoryItemId, quantity, unitCost are required',
      );
      err.statusCode = 400;
      return next(err);
    }

    if (sourceLocationId === destLocationId) {
      const err: AppError = new Error('Source and destination locations must be different');
      err.statusCode = 400;
      return next(err);
    }

    if (quantity <= 0) {
      const err: AppError = new Error('quantity must be positive');
      err.statusCode = 400;
      return next(err);
    }

    const transfer = await (prisma as any).stockTransfer.create({
      data: {
        businessProfileId,
        sourceLocationId,
        destLocationId,
        inventoryItemId,
        quantity,
        unitCost,
        transferDate: transferDate ? new Date(transferDate) : new Date(),
        notes,
      },
      include: {
        sourceLocation: { select: { name: true } },
        destLocation: { select: { name: true } },
        inventoryItem: { select: { name: true, code: true } },
      },
    });

    res.status(201).json(transfer);
  } catch (err) {
    next(err);
  }
}

export async function listTransfers(req: Request, res: Response, next: NextFunction): Promise<void> {
  try {
    const { id } = req.params as { id: string };
    const { page = '1', limit = '50' } = req.query as { page?: string; limit?: string };
    const pageNum = Math.max(1, parseInt(page, 10));
    const limitNum = Math.min(200, Math.max(1, parseInt(limit, 10)));

    const where = {
      OR: [{ sourceLocationId: id }, { destLocationId: id }],
    };

    const [data, total] = await Promise.all([
      (prisma as any).stockTransfer.findMany({
        where,
        orderBy: { transferDate: 'desc' },
        skip: (pageNum - 1) * limitNum,
        take: limitNum,
        include: {
          sourceLocation: { select: { name: true } },
          destLocation: { select: { name: true } },
          inventoryItem: { select: { name: true, code: true } },
        },
      }),
      (prisma as any).stockTransfer.count({ where }),
    ]);

    res.json({
      data,
      pagination: { page: pageNum, limit: limitNum, total, totalPages: Math.ceil(total / limitNum) },
    });
  } catch (err) {
    next(err);
  }
}

// ---------------------------------------------------------------------------
// Consolidated report across all locations
// ---------------------------------------------------------------------------

export async function getConsolidatedReport(req: Request, res: Response, next: NextFunction): Promise<void> {
  try {
    const businessProfileId = requireBizId(req, next);
    if (!businessProfileId) return;

    const { year, month } = req.query as { year?: string; month?: string };

    // Build date range filter
    let dateFilter: Record<string, Date> = {};
    if (year && month) {
      const y = parseInt(year, 10);
      const m = parseInt(month, 10);
      dateFilter = {
        gte: new Date(y, m - 1, 1),
        lt: new Date(y, m, 1),
      };
    } else if (year) {
      const y = parseInt(year, 10);
      dateFilter = {
        gte: new Date(y, 0, 1),
        lt: new Date(y + 1, 0, 1),
      };
    }

    const txWhere: Record<string, unknown> = { businessProfileId };
    if (Object.keys(dateFilter).length > 0) txWhere.date = dateFilter;

    // Get all locations
    const locations = await (prisma as any).location.findMany({
      where: { businessProfileId, status: 'ACTIVE' },
      orderBy: { name: 'asc' },
    });

    // Get transactions grouped by location
    const txByLocation = await (prisma as any).transaction.groupBy({
      by: ['locationId', 'type'],
      where: txWhere,
      _sum: { totalAmount: true },
    });

    // Build per-location summary
    type LocationRow = { id: string; name: string; revenue: number; expense: number; net: number };
    const locationMap = new Map<string, LocationRow>();

    for (const loc of locations) {
      locationMap.set(loc.id, { id: loc.id, name: loc.name, revenue: 0, expense: 0, net: 0 });
    }
    // Handle unassigned transactions (no locationId)
    locationMap.set('unassigned', { id: 'unassigned', name: 'Chưa phân bổ', revenue: 0, expense: 0, net: 0 });

    for (const row of txByLocation) {
      const key = row.locationId ?? 'unassigned';
      if (!locationMap.has(key)) {
        locationMap.set(key, { id: key, name: 'Chưa phân bổ', revenue: 0, expense: 0, net: 0 });
      }
      const entry = locationMap.get(key)!;
      const amount = parseFloat((row._sum.totalAmount ?? 0).toString());
      if (row.type === 'REVENUE') entry.revenue += amount;
      if (row.type === 'EXPENSE') entry.expense += amount;
      entry.net = entry.revenue - entry.expense;
    }

    const rows = [...locationMap.values()].filter(r => r.revenue > 0 || r.expense > 0);

    const totals = rows.reduce(
      (acc, r) => ({
        totalRevenue: acc.totalRevenue + r.revenue,
        totalExpense: acc.totalExpense + r.expense,
        totalNet: acc.totalNet + r.net,
      }),
      { totalRevenue: 0, totalExpense: 0, totalNet: 0 },
    );

    res.json({
      period: { year: year ? parseInt(year, 10) : null, month: month ? parseInt(month, 10) : null },
      locations: rows,
      totals,
    });
  } catch (err) {
    next(err);
  }
}
