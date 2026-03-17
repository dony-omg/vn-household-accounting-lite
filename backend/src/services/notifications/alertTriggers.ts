/**
 * Alert trigger service — Epic H
 *
 * Checks conditions and creates Notification records.
 * Triggered by the event bus or by a scheduled job (cron).
 *
 * Trigger types:
 *   1. TAX_DEADLINE: 7, 3, 1 days before deadline
 *   2. LOW_STOCK: inventory item below minimumStock
 *   3. OVERDUE_RECEIVABLE: customer debt 30/60/90+ days overdue
 *   4. EXPENSE_SPIKE: current month expenses > 2× rolling average
 */

import type { PrismaClient } from '@prisma/client';
import { computeTaxDeadlines } from './taxCalendar.service';

export async function checkTaxDeadlineAlerts(
  prisma: PrismaClient,
  businessProfileId: string,
  taxRegime: 'MONTHLY' | 'QUARTERLY' | 'ANNUAL' = 'QUARTERLY',
  referenceDate = new Date(),
): Promise<number> {
  const deadlines = computeTaxDeadlines(taxRegime, 6, referenceDate);
  let created = 0;

  for (const deadline of deadlines) {
    const { daysUntilDue } = deadline;
    if (![7, 3, 1].includes(daysUntilDue)) continue;

    // Avoid duplicate notifications on same day
    const existing = await (prisma as any).notification.findFirst({
      where: {
        businessProfileId,
        type: 'TAX_DEADLINE',
        metadata: { path: ['dueDate'], equals: deadline.dueDate.toISOString() },
        createdAt: { gte: new Date(referenceDate.getTime() - 24 * 60 * 60 * 1000) },
      },
    });
    if (existing) continue;

    await (prisma as any).notification.create({
      data: {
        businessProfileId,
        type: 'TAX_DEADLINE',
        title: `Nhắc nhở nộp thuế — còn ${daysUntilDue} ngày`,
        body: `${deadline.label} đến hạn vào ngày ${deadline.dueDate.toLocaleDateString('vi-VN')}.`,
        metadata: { dueDate: deadline.dueDate.toISOString(), period: deadline.period },
      },
    });
    created++;
  }

  return created;
}

export async function checkLowStockAlerts(
  prisma: PrismaClient,
  businessProfileId: string,
): Promise<number> {
  const lowStockItems = await prisma.inventoryItem.findMany({
    where: {
      businessProfileId,
      isActive: true,
      minimumStock: { not: null },
    },
    select: { id: true, name: true, currentStock: true, minimumStock: true },
  });

  let created = 0;
  const today = new Date();
  today.setHours(0, 0, 0, 0);

  for (const item of lowStockItems) {
    const current = parseFloat(item.currentStock.toString());
    const minimum = parseFloat(item.minimumStock!.toString());
    if (current >= minimum) continue;

    // Don't duplicate alerts for same item today
    const existing = await (prisma as any).notification.findFirst({
      where: {
        businessProfileId,
        type: 'LOW_STOCK',
        metadata: { path: ['itemId'], equals: item.id },
        createdAt: { gte: today },
      },
    });
    if (existing) continue;

    await (prisma as any).notification.create({
      data: {
        businessProfileId,
        type: 'LOW_STOCK',
        title: `Tồn kho thấp: ${item.name}`,
        body: `Còn ${current} ${item.name} (ngưỡng tối thiểu: ${minimum}).`,
        metadata: { itemId: item.id, currentStock: current, minimumStock: minimum },
      },
    });
    created++;
  }

  return created;
}

export async function checkExpenseSpikeAlerts(
  prisma: PrismaClient,
  businessProfileId: string,
  referenceDate = new Date(),
): Promise<number> {
  const now = referenceDate;
  const currentMonthStart = new Date(now.getFullYear(), now.getMonth(), 1);

  // Current month total expenses
  const currentMonth = await prisma.transaction.aggregate({
    where: { businessProfileId, type: 'EXPENSE', date: { gte: currentMonthStart } },
    _sum: { totalAmount: true },
  });

  // Rolling 3-month average (excluding current month)
  const threeMonthsAgo = new Date(now.getFullYear(), now.getMonth() - 3, 1);
  const threeMonthTotal = await prisma.transaction.aggregate({
    where: { businessProfileId, type: 'EXPENSE', date: { gte: threeMonthsAgo, lt: currentMonthStart } },
    _sum: { totalAmount: true },
  });

  const currentTotal = parseFloat(currentMonth._sum.totalAmount?.toString() ?? '0');
  const avg = parseFloat(threeMonthTotal._sum.totalAmount?.toString() ?? '0') / 3;

  if (avg <= 0 || currentTotal <= avg * 2) return 0;

  // Avoid duplicate
  const today = new Date(now.getFullYear(), now.getMonth(), 1);
  const existing = await (prisma as any).notification.findFirst({
    where: {
      businessProfileId,
      type: 'EXPENSE_SPIKE',
      createdAt: { gte: today },
    },
  });
  if (existing) return 0;

  await (prisma as any).notification.create({
    data: {
      businessProfileId,
      type: 'EXPENSE_SPIKE',
      title: 'Chi phí bất thường',
      body: `Chi phí tháng này (${currentTotal.toLocaleString('vi-VN')} VND) cao hơn gấp đôi trung bình 3 tháng gần nhất.`,
      metadata: { currentTotal, rollingAverage: avg },
    },
  });

  return 1;
}
