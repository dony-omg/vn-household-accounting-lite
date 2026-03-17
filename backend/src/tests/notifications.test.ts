import { describe, it, expect, vi, beforeEach } from 'vitest';
import request from 'supertest';
import { computeTaxDeadlines } from '../services/notifications/taxCalendar.service';

// ---------------------------------------------------------------------------
// Prisma mock
// ---------------------------------------------------------------------------
const mockNotification = {
  id: 'notif-1',
  businessProfileId: 'biz-1',
  userId: null,
  type: 'TAX_DEADLINE',
  title: 'Nhắc nhở nộp thuế — còn 7 ngày',
  body: 'Khai thuế GTGT đến hạn...',
  status: 'UNREAD',
  metadata: { period: '2026-03' },
  createdAt: new Date(),
  updatedAt: new Date(),
};

const mockPrefs = {
  id: 'pref-1',
  businessProfileId: 'biz-1',
  userId: 'user-1',
  taxDeadlineEnabled: true,
  taxDeadlineDaysBefore: [7, 3, 1],
  lowStockEnabled: true,
  overdueReceivableEnabled: true,
  expenseSpikeEnabled: true,
  digestEnabled: false,
  createdAt: new Date(),
  updatedAt: new Date(),
};

const mockPushSub = {
  id: 'sub-1',
  businessProfileId: 'biz-1',
  userId: 'user-1',
  endpoint: 'https://fcm.googleapis.com/push/sub123',
  p256dhKey: 'key123',
  authKey: 'auth123',
  userAgent: 'Chrome',
  createdAt: new Date(),
  updatedAt: new Date(),
};

const prismaMock = {
  notification: {
    findMany: vi.fn().mockResolvedValue([mockNotification]),
    findUnique: vi.fn().mockResolvedValue(mockNotification),
    findFirst: vi.fn().mockResolvedValue(null),
    create: vi.fn().mockResolvedValue(mockNotification),
    update: vi.fn().mockResolvedValue({ ...mockNotification, status: 'READ' }),
    updateMany: vi.fn().mockResolvedValue({ count: 3 }),
    count: vi.fn().mockResolvedValue(1),
  },
  notificationPreference: {
    findUnique: vi.fn().mockResolvedValue(mockPrefs),
    upsert: vi.fn().mockResolvedValue(mockPrefs),
  },
  pushSubscription: {
    upsert: vi.fn().mockResolvedValue(mockPushSub),
  },
  inventoryItem: {
    findMany: vi.fn().mockResolvedValue([]),
  },
  transaction: {
    aggregate: vi.fn().mockResolvedValue({ _sum: { totalAmount: null } }),
  },
  $queryRaw: vi.fn().mockResolvedValue([{ '?column?': 1 }]),
  $connect: vi.fn().mockResolvedValue(undefined),
};

vi.mock('../config/database', () => ({ default: prismaMock }));

const { default: app } = await import('../app');

beforeEach(() => {
  vi.clearAllMocks();
  prismaMock.notification.findMany.mockResolvedValue([mockNotification]);
  prismaMock.notification.findUnique.mockResolvedValue(mockNotification);
  prismaMock.notification.findFirst.mockResolvedValue(null);
  prismaMock.notification.count.mockResolvedValue(1);
  prismaMock.notification.update.mockResolvedValue({ ...mockNotification, status: 'READ' });
  prismaMock.notification.updateMany.mockResolvedValue({ count: 3 });
  prismaMock.notificationPreference.findUnique.mockResolvedValue(mockPrefs);
  prismaMock.notificationPreference.upsert.mockResolvedValue(mockPrefs);
  prismaMock.pushSubscription.upsert.mockResolvedValue(mockPushSub);
  prismaMock.inventoryItem.findMany.mockResolvedValue([]);
  prismaMock.transaction.aggregate.mockResolvedValue({ _sum: { totalAmount: null } });
});

// ===========================================================================
// Tax calendar unit tests
// ===========================================================================

describe('computeTaxDeadlines', () => {
  const ref = new Date('2026-03-17');

  it('returns correct number of deadlines', () => {
    const deadlines = computeTaxDeadlines('QUARTERLY', 6, ref);
    expect(deadlines.length).toBeLessThanOrEqual(6);
    expect(deadlines.length).toBeGreaterThan(0);
  });

  it('all due dates are in the future', () => {
    const deadlines = computeTaxDeadlines('QUARTERLY', 6, ref);
    for (const d of deadlines) {
      expect(d.dueDate.getTime()).toBeGreaterThan(ref.getTime());
    }
  });

  it('deadlines are sorted by due date ascending', () => {
    const deadlines = computeTaxDeadlines('QUARTERLY', 6, ref);
    for (let i = 1; i < deadlines.length; i++) {
      expect(deadlines[i]!.dueDate.getTime()).toBeGreaterThanOrEqual(deadlines[i - 1]!.dueDate.getTime());
    }
  });

  it('daysUntilDue matches deadline date', () => {
    const deadlines = computeTaxDeadlines('QUARTERLY', 3, ref);
    for (const d of deadlines) {
      const expected = Math.ceil((d.dueDate.getTime() - ref.getTime()) / (1000 * 60 * 60 * 24));
      expect(d.daysUntilDue).toBe(expected);
    }
  });

  it('MONTHLY regime includes monthly VAT deadlines', () => {
    const deadlines = computeTaxDeadlines('MONTHLY', 3, ref);
    const hasMonthly = deadlines.some((d) => d.type === 'MONTHLY');
    expect(hasMonthly).toBe(true);
  });

  it('includes annual finalization deadline', () => {
    const deadlines = computeTaxDeadlines('QUARTERLY', 10, ref);
    const hasAnnual = deadlines.some((d) => d.type === 'ANNUAL_FINALIZATION');
    expect(hasAnnual).toBe(true);
  });
});

// ===========================================================================
// Notification API tests
// ===========================================================================

describe('GET /api/notifications', () => {
  it('returns 400 if businessProfileId missing', async () => {
    const res = await request(app).get('/api/notifications');
    expect(res.status).toBe(400);
  });

  it('returns paginated notifications with unreadCount', async () => {
    const res = await request(app).get('/api/notifications?businessProfileId=biz-1');
    expect(res.status).toBe(200);
    expect(res.body.data).toHaveLength(1);
    expect(res.body).toHaveProperty('unreadCount');
    expect(res.body.pagination.total).toBe(1);
  });
});

describe('PATCH /api/notifications/:id', () => {
  it('returns 400 for invalid status', async () => {
    const res = await request(app)
      .patch('/api/notifications/notif-1')
      .send({ status: 'INVALID' });
    expect(res.status).toBe(400);
  });

  it('marks notification as READ', async () => {
    const res = await request(app)
      .patch('/api/notifications/notif-1')
      .send({ status: 'READ' });
    expect(res.status).toBe(200);
    expect(res.body.status).toBe('READ');
  });

  it('returns 404 for unknown notification', async () => {
    prismaMock.notification.findUnique.mockResolvedValue(null);
    const res = await request(app)
      .patch('/api/notifications/nope')
      .send({ status: 'READ' });
    expect(res.status).toBe(404);
  });
});

describe('POST /api/notifications/mark-all-read', () => {
  it('marks all unread as read', async () => {
    const res = await request(app)
      .post('/api/notifications/mark-all-read')
      .send({ businessProfileId: 'biz-1' });
    expect(res.status).toBe(200);
    expect(res.body).toHaveProperty('updated', 3);
  });
});

describe('GET /api/notifications/tax-calendar', () => {
  it('returns 400 if businessProfileId missing', async () => {
    const res = await request(app).get('/api/notifications/tax-calendar');
    expect(res.status).toBe(400);
  });

  it('returns tax deadlines', async () => {
    const res = await request(app).get('/api/notifications/tax-calendar?businessProfileId=biz-1');
    expect(res.status).toBe(200);
    expect(res.body).toHaveProperty('deadlines');
    expect(Array.isArray(res.body.deadlines)).toBe(true);
    expect(res.body.deadlines.length).toBeGreaterThan(0);
  });

  it('returns 400 for invalid regime', async () => {
    const res = await request(app).get('/api/notifications/tax-calendar?businessProfileId=biz-1&regime=INVALID');
    expect(res.status).toBe(400);
  });
});

describe('GET /api/notifications/preferences', () => {
  it('returns preferences for user', async () => {
    const res = await request(app).get('/api/notifications/preferences?businessProfileId=biz-1&userId=user-1');
    expect(res.status).toBe(200);
    expect(res.body).toHaveProperty('taxDeadlineEnabled');
  });

  it('returns defaults if not configured', async () => {
    prismaMock.notificationPreference.findUnique.mockResolvedValue(null);
    const res = await request(app).get('/api/notifications/preferences?businessProfileId=biz-1&userId=user-1');
    expect(res.status).toBe(200);
    expect(res.body.taxDeadlineEnabled).toBe(true);
  });
});

describe('PATCH /api/notifications/preferences', () => {
  it('upserts preferences', async () => {
    const res = await request(app)
      .patch('/api/notifications/preferences')
      .send({ businessProfileId: 'biz-1', userId: 'user-1', lowStockEnabled: false });
    expect(res.status).toBe(200);
  });

  it('returns 400 if userId missing', async () => {
    const res = await request(app)
      .patch('/api/notifications/preferences')
      .send({ businessProfileId: 'biz-1' });
    expect(res.status).toBe(400);
  });
});

describe('POST /api/notifications/subscriptions', () => {
  it('registers push subscription', async () => {
    const res = await request(app)
      .post('/api/notifications/subscriptions')
      .send({
        businessProfileId: 'biz-1',
        userId: 'user-1',
        endpoint: 'https://fcm.googleapis.com/push/sub123',
        p256dhKey: 'key123',
        authKey: 'auth123',
      });
    expect(res.status).toBe(201);
    expect(res.body).toHaveProperty('id');
  });

  it('returns 400 if required fields missing', async () => {
    const res = await request(app)
      .post('/api/notifications/subscriptions')
      .send({ businessProfileId: 'biz-1' });
    expect(res.status).toBe(400);
  });
});

describe('POST /api/notifications/trigger', () => {
  it('runs all alert checks and returns counts', async () => {
    const res = await request(app)
      .post('/api/notifications/trigger')
      .send({ businessProfileId: 'biz-1' });
    expect(res.status).toBe(200);
    expect(res.body).toHaveProperty('taxDeadlineAlerts');
    expect(res.body).toHaveProperty('lowStockAlerts');
    expect(res.body).toHaveProperty('expenseSpikeAlerts');
  });
});
