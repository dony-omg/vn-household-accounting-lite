/**
 * AR/AP Aging calculation — Epic D
 *
 * Buckets outstanding transactions by how many days past due they are:
 *   current:  due date ≥ today
 *   30d:      1-30 days overdue
 *   60d:      31-60 days overdue
 *   90plus:   61+ days overdue
 */

export interface AgingBuckets {
  current: number;  // Amount due today or in future
  days30: number;   // 1-30 days overdue
  days60: number;   // 31-60 days overdue
  days90plus: number; // 61+ days overdue
  total: number;
}

export interface AgingTransaction {
  dueDate: Date | null;
  amount: number;
  isPaid: boolean;
}

export function computeAgingBuckets(
  transactions: AgingTransaction[],
  referenceDate = new Date(),
): AgingBuckets {
  const buckets: AgingBuckets = { current: 0, days30: 0, days60: 0, days90plus: 0, total: 0 };

  const today = new Date(referenceDate);
  today.setHours(0, 0, 0, 0);

  for (const tx of transactions) {
    if (tx.isPaid) continue;
    const amount = Math.abs(tx.amount);

    if (!tx.dueDate) {
      // No due date — treat as current
      buckets.current += amount;
    } else {
      const due = new Date(tx.dueDate);
      due.setHours(0, 0, 0, 0);
      const diffDays = Math.floor((today.getTime() - due.getTime()) / (1000 * 60 * 60 * 24));

      if (diffDays <= 0) {
        buckets.current += amount;
      } else if (diffDays <= 30) {
        buckets.days30 += amount;
      } else if (diffDays <= 60) {
        buckets.days60 += amount;
      } else {
        buckets.days90plus += amount;
      }
    }

    buckets.total += amount;
  }

  // Round to avoid floating point noise
  buckets.current = Math.round(buckets.current);
  buckets.days30 = Math.round(buckets.days30);
  buckets.days60 = Math.round(buckets.days60);
  buckets.days90plus = Math.round(buckets.days90plus);
  buckets.total = Math.round(buckets.total);

  return buckets;
}

/**
 * Generate a reminder message draft for WhatsApp/Zalo.
 */
export function generateReminderMessage(params: {
  customerName: string;
  outstandingAmount: number;
  oldestDueDate: Date | null;
  businessName: string;
}): string {
  const { customerName, outstandingAmount, oldestDueDate, businessName } = params;
  const formattedAmount = outstandingAmount.toLocaleString('vi-VN');
  const dueDateStr = oldestDueDate
    ? oldestDueDate.toLocaleDateString('vi-VN', { day: '2-digit', month: '2-digit', year: 'numeric' })
    : 'đã đến hạn';

  return (
    `Kính gửi ${customerName},\n\n` +
    `Đây là thông báo nhắc nhở từ ${businessName}.\n\n` +
    `Hiện tại quý khách còn số dư công nợ chưa thanh toán là ` +
    `${formattedAmount} VNĐ, đến hạn ngày ${dueDateStr}.\n\n` +
    `Kính mong quý khách vui lòng thanh toán để tránh phát sinh lãi phạt.\n\n` +
    `Trân trọng,\n${businessName}`
  );
}
