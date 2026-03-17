/**
 * Notifications Controller — Epic H
 *
 * GET    /notifications?businessProfileId=&userId=&status=UNREAD&page=&limit=
 * PATCH  /notifications/:id          — mark read/dismissed
 * POST   /notifications/mark-all-read
 * GET    /notifications/tax-calendar?businessProfileId=&regime=
 * GET    /notifications/preferences?businessProfileId=&userId=
 * PATCH  /notifications/preferences
 * POST   /notifications/subscriptions — register Web Push subscription
 * POST   /notifications/trigger       — manually fire all alert checks (dev/cron use)
 */

import { Request, Response, NextFunction } from 'express';
import prisma from '../config/database';
import { computeTaxDeadlines } from '../services/notifications/taxCalendar.service';
import {
  checkTaxDeadlineAlerts,
  checkLowStockAlerts,
  checkExpenseSpikeAlerts,
} from '../services/notifications/alertTriggers';
import type { AppError } from '../middleware/errorHandler';

function requireBizId(req: Request, next: NextFunction): string | null {
  const id = (req.query.businessProfileId ?? req.body?.businessProfileId) as string | undefined;
  if (!id) { const err: AppError = new Error('businessProfileId is required'); err.statusCode = 400; next(err); return null; }
  return id;
}

// ---------------------------------------------------------------------------
// GET /notifications
// ---------------------------------------------------------------------------
export async function listNotifications(req: Request, res: Response, next: NextFunction): Promise<void> {
  try {
    const businessProfileId = requireBizId(req, next);
    if (!businessProfileId) return;

    const { userId, status, page = '1', limit = '50' } = req.query as {
      userId?: string; status?: string; page?: string; limit?: string;
    };

    const pageNum = Math.max(1, parseInt(page, 10));
    const limitNum = Math.min(200, Math.max(1, parseInt(limit, 10)));

    const where = {
      businessProfileId,
      ...(userId && { OR: [{ userId }, { userId: null }] }),
      ...(status && { status }),
    };

    const [data, total, unreadCount] = await Promise.all([
      (prisma as any).notification.findMany({
        where,
        orderBy: { createdAt: 'desc' },
        skip: (pageNum - 1) * limitNum,
        take: limitNum,
      }),
      (prisma as any).notification.count({ where }),
      (prisma as any).notification.count({ where: { ...where, status: 'UNREAD' } }),
    ]);

    res.json({ data, pagination: { page: pageNum, limit: limitNum, total, totalPages: Math.ceil(total / limitNum) }, unreadCount });
  } catch (err) { next(err); }
}

// ---------------------------------------------------------------------------
// PATCH /notifications/:id
// ---------------------------------------------------------------------------
export async function updateNotification(req: Request, res: Response, next: NextFunction): Promise<void> {
  try {
    const { id } = req.params as { id: string };
    const { status } = req.body as { status?: 'READ' | 'DISMISSED' };

    if (!status || !['READ', 'DISMISSED'].includes(status)) {
      const err: AppError = new Error('status must be READ or DISMISSED');
      err.statusCode = 400;
      return next(err);
    }

    const existing = await (prisma as any).notification.findUnique({ where: { id } });
    if (!existing) { const err: AppError = new Error('Notification not found'); err.statusCode = 404; return next(err); }

    const updated = await (prisma as any).notification.update({ where: { id }, data: { status } });
    res.json(updated);
  } catch (err) { next(err); }
}

// ---------------------------------------------------------------------------
// POST /notifications/mark-all-read
// ---------------------------------------------------------------------------
export async function markAllRead(req: Request, res: Response, next: NextFunction): Promise<void> {
  try {
    const businessProfileId = requireBizId(req, next);
    if (!businessProfileId) return;

    const { userId } = req.body as { userId?: string };
    const where = {
      businessProfileId,
      status: 'UNREAD',
      ...(userId && { OR: [{ userId }, { userId: null }] }),
    };

    const { count } = await (prisma as any).notification.updateMany({ where, data: { status: 'READ' } });
    res.json({ updated: count });
  } catch (err) { next(err); }
}

// ---------------------------------------------------------------------------
// GET /notifications/tax-calendar
// ---------------------------------------------------------------------------
export async function getTaxCalendar(req: Request, res: Response, next: NextFunction): Promise<void> {
  try {
    const businessProfileId = requireBizId(req, next);
    if (!businessProfileId) return;

    const { regime = 'QUARTERLY', count = '6' } = req.query as { regime?: string; count?: string };

    if (!['MONTHLY', 'QUARTERLY', 'ANNUAL'].includes(regime)) {
      const err: AppError = new Error('regime must be MONTHLY, QUARTERLY, or ANNUAL');
      err.statusCode = 400;
      return next(err);
    }

    const deadlines = computeTaxDeadlines(
      regime as 'MONTHLY' | 'QUARTERLY' | 'ANNUAL',
      Math.min(24, Math.max(1, parseInt(count, 10))),
    );

    res.json({ businessProfileId, regime, deadlines });
  } catch (err) { next(err); }
}

// ---------------------------------------------------------------------------
// GET /notifications/preferences
// ---------------------------------------------------------------------------
export async function getPreferences(req: Request, res: Response, next: NextFunction): Promise<void> {
  try {
    const businessProfileId = requireBizId(req, next);
    if (!businessProfileId) return;

    const { userId } = req.query as { userId?: string };
    if (!userId) { const err: AppError = new Error('userId is required'); err.statusCode = 400; return next(err); }

    const prefs = await (prisma as any).notificationPreference.findUnique({
      where: { businessProfileId_userId: { businessProfileId, userId } },
    });

    if (!prefs) {
      // Return defaults if not yet configured
      res.json({ businessProfileId, userId, taxDeadlineEnabled: true, taxDeadlineDaysBefore: [7, 3, 1], lowStockEnabled: true, overdueReceivableEnabled: true, expenseSpikeEnabled: true, digestEnabled: false });
      return;
    }

    res.json(prefs);
  } catch (err) { next(err); }
}

// ---------------------------------------------------------------------------
// PATCH /notifications/preferences
// ---------------------------------------------------------------------------
export async function updatePreferences(req: Request, res: Response, next: NextFunction): Promise<void> {
  try {
    const { businessProfileId, userId, ...updates } = req.body as {
      businessProfileId?: string;
      userId?: string;
      taxDeadlineEnabled?: boolean;
      taxDeadlineDaysBefore?: number[];
      lowStockEnabled?: boolean;
      overdueReceivableEnabled?: boolean;
      expenseSpikeEnabled?: boolean;
      digestEnabled?: boolean;
    };

    if (!businessProfileId || !userId) {
      const err: AppError = new Error('businessProfileId and userId are required');
      err.statusCode = 400;
      return next(err);
    }

    const prefs = await (prisma as any).notificationPreference.upsert({
      where: { businessProfileId_userId: { businessProfileId, userId } },
      create: { businessProfileId, userId, ...updates },
      update: updates,
    });

    res.json(prefs);
  } catch (err) { next(err); }
}

// ---------------------------------------------------------------------------
// POST /notifications/subscriptions
// ---------------------------------------------------------------------------
export async function registerPushSubscription(req: Request, res: Response, next: NextFunction): Promise<void> {
  try {
    const { businessProfileId, userId, endpoint, p256dhKey, authKey, userAgent } = req.body as {
      businessProfileId?: string;
      userId?: string;
      endpoint?: string;
      p256dhKey?: string;
      authKey?: string;
      userAgent?: string;
    };

    if (!businessProfileId || !userId || !endpoint || !p256dhKey || !authKey) {
      const err: AppError = new Error('businessProfileId, userId, endpoint, p256dhKey, authKey are required');
      err.statusCode = 400;
      return next(err);
    }

    const sub = await (prisma as any).pushSubscription.upsert({
      where: { endpoint },
      create: { businessProfileId, userId, endpoint, p256dhKey, authKey, userAgent },
      update: { p256dhKey, authKey, userAgent },
    });

    res.status(201).json(sub);
  } catch (err) { next(err); }
}

// ---------------------------------------------------------------------------
// POST /notifications/trigger (dev/cron endpoint)
// ---------------------------------------------------------------------------
export async function triggerAlerts(req: Request, res: Response, next: NextFunction): Promise<void> {
  try {
    const businessProfileId = requireBizId(req, next);
    if (!businessProfileId) return;

    const [taxAlerts, stockAlerts, spikeAlerts] = await Promise.all([
      checkTaxDeadlineAlerts(prisma as any, businessProfileId),
      checkLowStockAlerts(prisma as any, businessProfileId),
      checkExpenseSpikeAlerts(prisma as any, businessProfileId),
    ]);

    res.json({ taxDeadlineAlerts: taxAlerts, lowStockAlerts: stockAlerts, expenseSpikeAlerts: spikeAlerts });
  } catch (err) { next(err); }
}
