import { Request, Response, NextFunction } from 'express';
import { InventoryMovementType } from '@prisma/client';
import prisma from '../config/database';
import { AppError } from '../middleware/errorHandler';

// ---------------------------------------------------------------------------
// Product catalog (InventoryItem) CRUD
// ---------------------------------------------------------------------------

export async function listItems(req: Request, res: Response, next: NextFunction): Promise<void> {
  try {
    const { businessId } = req.params as { businessId: string };
    const { lowStock, search } = req.query as { lowStock?: string; search?: string };

    const items = await prisma.inventoryItem.findMany({
      where: {
        businessProfileId: businessId,
        isActive: true,
        ...(search && {
          OR: [
            { name: { contains: search, mode: 'insensitive' } },
            { code: { contains: search, mode: 'insensitive' } },
          ],
        }),
      },
      orderBy: { name: 'asc' },
    });

    const result = lowStock === 'true'
      ? items.filter((item) => item.minimumStock !== null && Number(item.currentStock) <= Number(item.minimumStock))
      : items;

    res.json({ data: result });
  } catch (err) {
    next(err);
  }
}

export async function getItem(req: Request, res: Response, next: NextFunction): Promise<void> {
  try {
    const { businessId, itemId } = req.params as { businessId: string; itemId: string };

    const item = await prisma.inventoryItem.findFirst({
      where: { id: itemId, businessProfileId: businessId },
      include: {
        movements: {
          orderBy: { date: 'desc' },
          take: 20,
        },
      },
    });
    if (!item) {
      const err: AppError = new Error('Inventory item not found');
      err.statusCode = 404;
      return next(err);
    }
    res.json({ data: item });
  } catch (err) {
    next(err);
  }
}

export async function createItem(req: Request, res: Response, next: NextFunction): Promise<void> {
  try {
    const { businessId } = req.params as { businessId: string };
    const {
      code,
      name,
      unit,
      costPrice,
      sellingPrice,
      currentStock = 0,
      minimumStock,
      vatRate,
      description,
    } = req.body as {
      code: string;
      name: string;
      unit: string;
      costPrice: number;
      sellingPrice: number;
      currentStock?: number;
      minimumStock?: number;
      vatRate?: number;
      description?: string;
    };

    if (!code || !name || !unit || costPrice === undefined || sellingPrice === undefined) {
      const err: AppError = new Error('Missing required fields: code, name, unit, costPrice, sellingPrice');
      err.statusCode = 400;
      return next(err);
    }

    const item = await prisma.inventoryItem.create({
      data: {
        businessProfileId: businessId,
        code,
        name,
        unit,
        costPrice,
        sellingPrice,
        currentStock,
        minimumStock: minimumStock ?? null,
        vatRate: vatRate ?? null,
        description,
      },
    });

    res.status(201).json({ data: item });
  } catch (err) {
    next(err);
  }
}

export async function updateItem(req: Request, res: Response, next: NextFunction): Promise<void> {
  try {
    const { businessId, itemId } = req.params as { businessId: string; itemId: string };

    const existing = await prisma.inventoryItem.findFirst({
      where: { id: itemId, businessProfileId: businessId },
    });
    if (!existing) {
      const err: AppError = new Error('Inventory item not found');
      err.statusCode = 404;
      return next(err);
    }

    const data = req.body as Partial<{
      name: string;
      unit: string;
      costPrice: number;
      sellingPrice: number;
      minimumStock: number;
      vatRate: number;
      description: string;
      isActive: boolean;
    }>;

    const item = await prisma.inventoryItem.update({
      where: { id: itemId },
      data,
    });
    res.json({ data: item });
  } catch (err) {
    next(err);
  }
}

export async function deleteItem(req: Request, res: Response, next: NextFunction): Promise<void> {
  try {
    const { businessId, itemId } = req.params as { businessId: string; itemId: string };

    const existing = await prisma.inventoryItem.findFirst({
      where: { id: itemId, businessProfileId: businessId },
    });
    if (!existing) {
      const err: AppError = new Error('Inventory item not found');
      err.statusCode = 404;
      return next(err);
    }

    await prisma.inventoryItem.update({ where: { id: itemId }, data: { isActive: false } });
    res.status(204).send();
  } catch (err) {
    next(err);
  }
}

// ---------------------------------------------------------------------------
// Stock movements
// ---------------------------------------------------------------------------

export async function listMovements(req: Request, res: Response, next: NextFunction): Promise<void> {
  try {
    const { businessId, itemId } = req.params as { businessId: string; itemId: string };
    const { dateFrom, dateTo } = req.query as { dateFrom?: string; dateTo?: string };

    const item = await prisma.inventoryItem.findFirst({
      where: { id: itemId, businessProfileId: businessId },
    });
    if (!item) {
      const err: AppError = new Error('Inventory item not found');
      err.statusCode = 404;
      return next(err);
    }

    const movements = await prisma.inventoryMovement.findMany({
      where: {
        inventoryItemId: itemId,
        ...((dateFrom || dateTo) && {
          date: {
            ...(dateFrom && { gte: new Date(dateFrom) }),
            ...(dateTo && { lte: new Date(dateTo) }),
          },
        }),
      },
      orderBy: { date: 'desc' },
    });

    res.json({ data: movements });
  } catch (err) {
    next(err);
  }
}

/**
 * Record a stock movement. For PURCHASE and SALE types the caller can optionally
 * provide debitAccountId / creditAccountId to auto-create a linked financial
 * Transaction for COGS/revenue recognition.
 */
export async function createMovement(req: Request, res: Response, next: NextFunction): Promise<void> {
  try {
    const { businessId, itemId } = req.params as { businessId: string; itemId: string };
    const {
      type,
      quantity,
      unitCost,
      date,
      reference,
      notes,
      // Optional: link to a financial transaction
      debitAccountId,
      creditAccountId,
      categoryId,
      taxPeriodId,
    } = req.body as {
      type: InventoryMovementType;
      quantity: number;
      unitCost: number;
      date: string;
      reference?: string;
      notes?: string;
      debitAccountId?: string;
      creditAccountId?: string;
      categoryId?: string;
      taxPeriodId?: string;
    };

    if (!type || quantity === undefined || unitCost === undefined || !date) {
      const err: AppError = new Error('Missing required fields: type, quantity, unitCost, date');
      err.statusCode = 400;
      return next(err);
    }

    if (type === 'ADJUSTMENT' && !notes) {
      const err: AppError = new Error('Stock adjustments require a reason note (notes field is required)');
      err.statusCode = 400;
      return next(err);
    }

    const item = await prisma.inventoryItem.findFirst({
      where: { id: itemId, businessProfileId: businessId },
    });
    if (!item) {
      const err: AppError = new Error('Inventory item not found');
      err.statusCode = 404;
      return next(err);
    }

    const stockBefore = Number(item.currentStock);
    // SALE / RETURN_OUT reduce stock; PURCHASE / RETURN_IN / ADJUSTMENT can be positive or negative
    const stockDelta = ['SALE', 'RETURN_OUT'].includes(type) ? -Math.abs(quantity) : quantity;
    const stockAfter = stockBefore + stockDelta;

    if (stockAfter < 0) {
      const err: AppError = new Error(`Insufficient stock: available ${stockBefore}, requested ${Math.abs(stockDelta)}`);
      err.statusCode = 422;
      return next(err);
    }

    const totalCost = Math.abs(quantity) * unitCost;

    const result = await prisma.$transaction(async (trx) => {
      // Calculate weighted average cost for PURCHASE movements
      // WAC = (existingStock × currentCostPrice + purchaseQty × purchaseUnitCost) / newStock
      let newCostPrice: number | undefined;
      if (type === 'PURCHASE' && quantity > 0 && stockAfter > 0) {
        const existingValue = stockBefore * Number(item.costPrice);
        const incomingValue = quantity * unitCost;
        newCostPrice = (existingValue + incomingValue) / stockAfter;
      }

      // Update stock level (and costPrice if WAC changed)
      await trx.inventoryItem.update({
        where: { id: itemId },
        data: {
          currentStock: stockAfter,
          ...(newCostPrice !== undefined && { costPrice: newCostPrice }),
        },
      });

      let linkedTransactionId: string | undefined;

      // Auto-create financial transaction for PURCHASE/SALE if account IDs provided
      if (debitAccountId && creditAccountId && categoryId) {
        const txType = type === 'PURCHASE' ? 'EXPENSE' : type === 'SALE' ? 'REVENUE' : null;
        if (txType) {
          const amount = type === 'SALE' ? Math.abs(quantity) * Number(item.sellingPrice) : totalCost;
          const vatRate = item.vatRate ? Number(item.vatRate) : 0;
          const vatAmount = Math.round(amount * (vatRate / 100));
          const totalAmount = amount + vatAmount;

          const financialTx = await trx.transaction.create({
            data: {
              businessProfileId: businessId,
              type: txType,
              categoryId,
              debitAccountId,
              creditAccountId,
              amount,
              vatRate,
              vatAmount,
              totalAmount,
              date: new Date(date),
              description: `${type}: ${item.name} × ${Math.abs(quantity)} ${item.unit}`,
              reference,
              ...(taxPeriodId && { taxPeriodId }),
            },
          });

          linkedTransactionId = financialTx.id;

          // Update account balances
          await trx.account.update({
            where: { id: debitAccountId },
            data: { balance: { increment: totalAmount } },
          });
          await trx.account.update({
            where: { id: creditAccountId },
            data: { balance: { decrement: totalAmount } },
          });

          // Update tax period
          if (taxPeriodId) {
            if (txType === 'REVENUE') {
              await trx.taxPeriod.update({
                where: { id: taxPeriodId },
                data: {
                  totalRevenue: { increment: totalAmount },
                  netIncome: { increment: totalAmount },
                },
              });
            } else {
              await trx.taxPeriod.update({
                where: { id: taxPeriodId },
                data: {
                  totalExpense: { increment: totalAmount },
                  netIncome: { decrement: totalAmount },
                },
              });
            }
          }
        }
      }

      const movement = await trx.inventoryMovement.create({
        data: {
          inventoryItemId: itemId,
          type,
          quantity: stockDelta,
          unitCost,
          totalCost,
          stockBefore,
          stockAfter,
          reference,
          date: new Date(date),
          notes,
          ...(linkedTransactionId && { transactionId: linkedTransactionId }),
        },
      });

      return movement;
    });

    res.status(201).json({ data: result });
  } catch (err) {
    next(err);
  }
}

// ---------------------------------------------------------------------------
// Low-stock alerts
// ---------------------------------------------------------------------------

export async function getLowStockAlerts(req: Request, res: Response, next: NextFunction): Promise<void> {
  try {
    const { businessId } = req.params as { businessId: string };

    const items = await prisma.inventoryItem.findMany({
      where: { businessProfileId: businessId, isActive: true, minimumStock: { not: null } },
    });

    const alerts = items.filter(
      (item) => item.minimumStock !== null && Number(item.currentStock) <= Number(item.minimumStock),
    ).map((item) => ({
      id: item.id,
      code: item.code,
      name: item.name,
      unit: item.unit,
      currentStock: Number(item.currentStock),
      minimumStock: Number(item.minimumStock),
      shortfall: Number(item.minimumStock) - Number(item.currentStock),
      costToRestock: (Number(item.minimumStock) - Number(item.currentStock)) * Number(item.costPrice),
    }));

    res.json({ data: alerts, count: alerts.length });
  } catch (err) {
    next(err);
  }
}

// ---------------------------------------------------------------------------
// Cost-of-goods summary
// ---------------------------------------------------------------------------

export async function getCogsSummary(req: Request, res: Response, next: NextFunction): Promise<void> {
  try {
    const { businessId } = req.params as { businessId: string };
    const { dateFrom, dateTo } = req.query as { dateFrom?: string; dateTo?: string };

    const movements = await prisma.inventoryMovement.findMany({
      where: {
        inventoryItem: { businessProfileId: businessId },
        type: { in: ['PURCHASE', 'SALE'] },
        ...((dateFrom || dateTo) && {
          date: {
            ...(dateFrom && { gte: new Date(dateFrom) }),
            ...(dateTo && { lte: new Date(dateTo) }),
          },
        }),
      },
      include: { inventoryItem: { select: { name: true, code: true, unit: true } } },
    });

    const purchases = movements.filter((m) => m.type === 'PURCHASE');
    const sales = movements.filter((m) => m.type === 'SALE');

    const totalPurchaseCost = purchases.reduce((s, m) => s + Number(m.totalCost), 0);
    const totalSalesCost = sales.reduce((s, m) => s + Number(m.totalCost), 0);

    res.json({
      data: {
        totalPurchaseCost,
        totalSalesCost,
        grossProfit: totalSalesCost - totalPurchaseCost, // simplified; real COGS needs periodic inventory method
        purchaseCount: purchases.length,
        saleCount: sales.length,
        ...(dateFrom && { dateFrom }),
        ...(dateTo && { dateTo }),
      },
    });
  } catch (err) {
    next(err);
  }
}

// ---------------------------------------------------------------------------
// Inventory Valuation (Định giá tồn kho theo giá bình quân gia quyền)
// ---------------------------------------------------------------------------

/**
 * Returns inventory valuation for all active items using weighted average cost (WAC).
 * The costPrice field is kept up-to-date by createMovement for each PURCHASE.
 */
export async function getInventoryValuation(req: Request, res: Response, next: NextFunction): Promise<void> {
  try {
    const { businessId } = req.params as { businessId: string };

    const items = await prisma.inventoryItem.findMany({
      where: { businessProfileId: businessId, isActive: true },
      orderBy: { name: 'asc' },
    });

    const itemValuations = items.map((item) => {
      const stock = Number(item.currentStock);
      const wac = Number(item.costPrice);
      const value = stock * wac;
      const sellingValue = stock * Number(item.sellingPrice);
      return {
        id: item.id,
        code: item.code,
        name: item.name,
        unit: item.unit,
        currentStock: stock,
        weightedAverageCost: wac,
        inventoryValue: value,
        potentialRevenue: sellingValue,
        unrealizedMargin: sellingValue - value,
      };
    });

    const totalInventoryValue = itemValuations.reduce((s, i) => s + i.inventoryValue, 0);
    const totalPotentialRevenue = itemValuations.reduce((s, i) => s + i.potentialRevenue, 0);

    res.json({
      data: {
        items: itemValuations,
        summary: {
          totalItems: items.length,
          totalInventoryValue,
          totalPotentialRevenue,
          totalUnrealizedMargin: totalPotentialRevenue - totalInventoryValue,
        },
      },
    });
  } catch (err) {
    next(err);
  }
}
