import { Request, Response, NextFunction } from 'express';
import { TransactionType } from '@prisma/client';
import prisma from '../config/database';
import { AppError } from '../middleware/errorHandler';

export async function listCategories(req: Request, res: Response, next: NextFunction): Promise<void> {
  try {
    const { businessId } = req.params as { businessId: string };
    const { type } = req.query as { type?: string };

    const categories = await prisma.transactionCategory.findMany({
      where: {
        businessProfileId: businessId,
        isActive: true,
        ...(type && { type: type as TransactionType }),
      },
      orderBy: { name: 'asc' },
    });

    res.json({ data: categories });
  } catch (err) {
    next(err);
  }
}

export async function createCategory(req: Request, res: Response, next: NextFunction): Promise<void> {
  try {
    const { businessId } = req.params as { businessId: string };
    const { name, type, description } = req.body as {
      name: string;
      type: TransactionType;
      description?: string;
    };

    if (!name || !type) {
      const err: AppError = new Error('Missing required fields: name, type');
      err.statusCode = 400;
      return next(err);
    }

    if (!['REVENUE', 'EXPENSE', 'TRANSFER'].includes(type)) {
      const err: AppError = new Error('type must be one of: REVENUE, EXPENSE, TRANSFER');
      err.statusCode = 400;
      return next(err);
    }

    const category = await prisma.transactionCategory.create({
      data: {
        businessProfileId: businessId,
        name,
        type,
        description,
      },
    });

    res.status(201).json({ data: category });
  } catch (err) {
    next(err);
  }
}

export async function updateCategory(req: Request, res: Response, next: NextFunction): Promise<void> {
  try {
    const { businessId, categoryId } = req.params as { businessId: string; categoryId: string };
    const data = req.body as Partial<{ name: string; description: string; isActive: boolean }>;

    const existing = await prisma.transactionCategory.findFirst({
      where: { id: categoryId, businessProfileId: businessId },
    });
    if (!existing) {
      const err: AppError = new Error('Category not found');
      err.statusCode = 404;
      return next(err);
    }

    const category = await prisma.transactionCategory.update({
      where: { id: categoryId },
      data,
    });
    res.json({ data: category });
  } catch (err) {
    next(err);
  }
}

export async function deleteCategory(req: Request, res: Response, next: NextFunction): Promise<void> {
  try {
    const { businessId, categoryId } = req.params as { businessId: string; categoryId: string };

    const existing = await prisma.transactionCategory.findFirst({
      where: { id: categoryId, businessProfileId: businessId },
    });
    if (!existing) {
      const err: AppError = new Error('Category not found');
      err.statusCode = 404;
      return next(err);
    }

    await prisma.transactionCategory.update({
      where: { id: categoryId },
      data: { isActive: false },
    });
    res.status(204).send();
  } catch (err) {
    next(err);
  }
}
