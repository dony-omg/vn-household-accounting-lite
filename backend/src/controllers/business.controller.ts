import { Request, Response, NextFunction } from 'express';
import prisma from '../config/database';
import { AppError } from '../middleware/errorHandler';

export async function createBusiness(req: Request, res: Response, next: NextFunction): Promise<void> {
  try {
    const { taxCode, businessName, ownerName, address, phone, email, businessType, vatMethod, defaultVatRate } = req.body as {
      taxCode: string;
      businessName: string;
      ownerName: string;
      address: string;
      phone: string;
      email?: string;
      businessType: string;
      vatMethod?: 'DIRECT' | 'DEDUCTION';
      defaultVatRate?: number;
    };

    if (!taxCode || !businessName || !ownerName || !address || !phone || !businessType) {
      const err: AppError = new Error('Missing required fields: taxCode, businessName, ownerName, address, phone, businessType');
      err.statusCode = 400;
      return next(err);
    }

    const business = await prisma.businessProfile.create({
      data: {
        taxCode,
        businessName,
        ownerName,
        address,
        phone,
        email,
        businessType,
        ...(vatMethod && { vatMethod }),
        ...(defaultVatRate !== undefined && { defaultVatRate }),
      },
    });

    res.status(201).json({ data: business });
  } catch (err) {
    next(err);
  }
}

export async function getBusiness(req: Request, res: Response, next: NextFunction): Promise<void> {
  try {
    const { businessId } = req.params as { businessId: string };
    const business = await prisma.businessProfile.findUnique({ where: { id: businessId } });
    if (!business) {
      const err: AppError = new Error('Business not found');
      err.statusCode = 404;
      return next(err);
    }
    res.json({ data: business });
  } catch (err) {
    next(err);
  }
}

export async function listBusinesses(_req: Request, res: Response, next: NextFunction): Promise<void> {
  try {
    const businesses = await prisma.businessProfile.findMany({ orderBy: { createdAt: 'desc' } });
    res.json({ data: businesses });
  } catch (err) {
    next(err);
  }
}

export async function updateBusiness(req: Request, res: Response, next: NextFunction): Promise<void> {
  try {
    const { businessId } = req.params as { businessId: string };
    const data = req.body as Partial<{
      businessName: string;
      ownerName: string;
      address: string;
      phone: string;
      email: string;
      businessType: string;
      vatMethod: 'DIRECT' | 'DEDUCTION';
      defaultVatRate: number;
    }>;

    const business = await prisma.businessProfile.update({
      where: { id: businessId },
      data,
    });
    res.json({ data: business });
  } catch (err) {
    next(err);
  }
}
