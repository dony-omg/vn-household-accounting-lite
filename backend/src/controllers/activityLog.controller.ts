/**
 * Activity Log Controller — HKD Accounting Lite
 *
 * US-6.4: View activity log showing who entered or modified transactions.
 * Activity logs are retained for 12 months per acceptance criteria.
 */

import { Request, Response, NextFunction } from 'express';
import prisma from '../config/database';

const RETENTION_MONTHS = 12;

export async function listActivityLogs(req: Request, res: Response, next: NextFunction): Promise<void> {
  try {
    const { businessId } = req.params as { businessId: string };
    const {
      userId,
      entityType,
      action,
      dateFrom,
      dateTo,
      page = '1',
      limit = '50',
    } = req.query as {
      userId?: string;
      entityType?: string;
      action?: string;
      dateFrom?: string;
      dateTo?: string;
      page?: string;
      limit?: string;
    };

    const pageNum = Math.max(1, parseInt(page, 10));
    const limitNum = Math.min(200, Math.max(1, parseInt(limit, 10)));
    const skip = (pageNum - 1) * limitNum;

    // Enforce 12-month retention window
    const retentionCutoff = new Date();
    retentionCutoff.setMonth(retentionCutoff.getMonth() - RETENTION_MONTHS);

    const where = {
      businessProfileId: businessId,
      createdAt: {
        gte: dateFrom ? new Date(dateFrom) : retentionCutoff,
        ...(dateTo && { lte: new Date(dateTo) }),
      },
      ...(userId && { userId }),
      ...(entityType && { entityType }),
      ...(action && { action }),
    };

    const [logs, total] = await Promise.all([
      prisma.activityLog.findMany({
        where,
        include: {
          user: {
            select: { id: true, username: true, role: true },
          },
        },
        orderBy: { createdAt: 'desc' },
        skip,
        take: limitNum,
      }),
      prisma.activityLog.count({ where }),
    ]);

    res.json({
      data: logs,
      meta: { total, page: pageNum, limit: limitNum, pages: Math.ceil(total / limitNum) },
    });
  } catch (err) {
    next(err);
  }
}
