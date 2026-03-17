import { describe, it, expect, vi, beforeEach } from 'vitest';
import request from 'supertest';
import { computeAgingBuckets, generateReminderMessage } from '../services/crm/aging';

// ---------------------------------------------------------------------------
// Prisma mock
// ---------------------------------------------------------------------------
const mockCustomer = {
  id: 'cust-1',
  businessProfileId: 'biz-1',
  name: 'Cửa hàng Minh',
  taxCode: '0987654321',
  phone: '0912345678',
  email: 'minh@example.com',
  address: '456 Lê Lợi',
  creditLimit: 10000000,
  paymentTermDays: 30,
  outstandingDebt: 2000000,
  isActive: true,
  notes: null,
  createdAt: new Date(),
  updatedAt: new Date(),
};

const mockSupplier = {
  id: 'sup-1',
  businessProfileId: 'biz-1',
  name: 'Công ty XYZ',
  taxCode: '1111111111',
  phone: '0987654321',
  email: 'xyz@example.com',
  address: '789 Nguyễn Huệ',
  creditTermDays: 30,
  outstandingPayable: 5000000,
  isActive: true,
  notes: null,
  createdAt: new Date(),
  updatedAt: new Date(),
};

const prismaMock = {
  customer: {
    findMany: vi.fn().mockResolvedValue([mockCustomer]),
    findUnique: vi.fn().mockResolvedValue(mockCustomer),
    create: vi.fn().mockResolvedValue(mockCustomer),
    update: vi.fn().mockResolvedValue(mockCustomer),
    count: vi.fn().mockResolvedValue(1),
  },
  supplier: {
    findMany: vi.fn().mockResolvedValue([mockSupplier]),
    findUnique: vi.fn().mockResolvedValue(mockSupplier),
    create: vi.fn().mockResolvedValue(mockSupplier),
    update: vi.fn().mockResolvedValue(mockSupplier),
    count: vi.fn().mockResolvedValue(1),
  },
  $queryRaw: vi.fn().mockResolvedValue([{ '?column?': 1 }]),
  $connect: vi.fn().mockResolvedValue(undefined),
};

vi.mock('../config/database', () => ({ default: prismaMock }));

const { default: app } = await import('../app');

beforeEach(() => {
  vi.clearAllMocks();
  prismaMock.customer.findMany.mockResolvedValue([mockCustomer]);
  prismaMock.customer.findUnique.mockResolvedValue(mockCustomer);
  prismaMock.customer.create.mockResolvedValue(mockCustomer);
  prismaMock.customer.update.mockResolvedValue(mockCustomer);
  prismaMock.customer.count.mockResolvedValue(1);
  prismaMock.supplier.findMany.mockResolvedValue([mockSupplier]);
  prismaMock.supplier.findUnique.mockResolvedValue(mockSupplier);
  prismaMock.supplier.create.mockResolvedValue(mockSupplier);
  prismaMock.supplier.update.mockResolvedValue(mockSupplier);
  prismaMock.supplier.count.mockResolvedValue(1);
});

// ===========================================================================
// Aging calculation unit tests
// ===========================================================================

describe('computeAgingBuckets', () => {
  const today = new Date('2026-03-17');

  it('classifies future due date as current', () => {
    const txns = [{ dueDate: new Date('2026-04-01'), amount: 1000000, isPaid: false }];
    const result = computeAgingBuckets(txns, today);
    expect(result.current).toBe(1000000);
    expect(result.total).toBe(1000000);
  });

  it('classifies 1-30 day overdue as days30', () => {
    const txns = [{ dueDate: new Date('2026-03-01'), amount: 500000, isPaid: false }]; // 16 days overdue
    const result = computeAgingBuckets(txns, today);
    expect(result.days30).toBe(500000);
  });

  it('classifies 31-60 day overdue as days60', () => {
    const txns = [{ dueDate: new Date('2026-02-01'), amount: 800000, isPaid: false }]; // 44 days overdue
    const result = computeAgingBuckets(txns, today);
    expect(result.days60).toBe(800000);
  });

  it('classifies 61+ day overdue as days90plus', () => {
    const txns = [{ dueDate: new Date('2025-12-01'), amount: 2000000, isPaid: false }]; // 106+ days overdue
    const result = computeAgingBuckets(txns, today);
    expect(result.days90plus).toBe(2000000);
  });

  it('ignores paid transactions', () => {
    const txns = [{ dueDate: new Date('2026-02-01'), amount: 999999, isPaid: true }];
    const result = computeAgingBuckets(txns, today);
    expect(result.total).toBe(0);
  });

  it('totals all unpaid amounts', () => {
    const txns = [
      { dueDate: new Date('2026-04-01'), amount: 1000000, isPaid: false },
      { dueDate: new Date('2026-03-01'), amount: 500000, isPaid: false },
      { dueDate: new Date('2026-02-01'), amount: 800000, isPaid: false },
    ];
    const result = computeAgingBuckets(txns, today);
    expect(result.total).toBe(2300000);
  });

  it('treats null dueDate as current', () => {
    const txns = [{ dueDate: null, amount: 300000, isPaid: false }];
    const result = computeAgingBuckets(txns, today);
    expect(result.current).toBe(300000);
  });

  it('handles empty array', () => {
    const result = computeAgingBuckets([], today);
    expect(result.total).toBe(0);
    expect(result.current).toBe(0);
  });
});

describe('generateReminderMessage', () => {
  it('includes customer name, amount, and business name', () => {
    const msg = generateReminderMessage({
      customerName: 'Nguyễn Văn A',
      outstandingAmount: 2000000,
      oldestDueDate: new Date('2026-04-15'),
      businessName: 'Tạp Hóa Lan',
    });

    expect(msg).toContain('Nguyễn Văn A');
    expect(msg).toContain('2.000.000');
    expect(msg).toContain('Tạp Hóa Lan');
  });

  it('handles null dueDate gracefully', () => {
    const msg = generateReminderMessage({
      customerName: 'Test',
      outstandingAmount: 1000000,
      oldestDueDate: null,
      businessName: 'Business',
    });
    expect(typeof msg).toBe('string');
    expect(msg.length).toBeGreaterThan(0);
  });
});

// ===========================================================================
// Customer API tests
// ===========================================================================

describe('GET /api/crm/customers', () => {
  it('returns 400 if businessProfileId missing', async () => {
    const res = await request(app).get('/api/crm/customers');
    expect(res.status).toBe(400);
  });

  it('returns paginated customer list', async () => {
    const res = await request(app).get('/api/crm/customers?businessProfileId=biz-1');
    expect(res.status).toBe(200);
    expect(res.body.data).toHaveLength(1);
    expect(res.body.pagination.total).toBe(1);
  });

  it('sorts by debt_desc when requested', async () => {
    const res = await request(app).get('/api/crm/customers?businessProfileId=biz-1&sort=debt_desc');
    expect(res.status).toBe(200);
    expect(prismaMock.customer.findMany).toHaveBeenCalledWith(
      expect.objectContaining({ orderBy: { outstandingDebt: 'desc' } }),
    );
  });
});

describe('POST /api/crm/customers', () => {
  it('returns 400 if name missing', async () => {
    const res = await request(app)
      .post('/api/crm/customers')
      .send({ businessProfileId: 'biz-1' });
    expect(res.status).toBe(400);
  });

  it('creates customer successfully', async () => {
    const res = await request(app)
      .post('/api/crm/customers')
      .send({ businessProfileId: 'biz-1', name: 'New Customer', paymentTermDays: 30 });
    expect(res.status).toBe(201);
    expect(res.body).toHaveProperty('id');
  });
});

describe('GET /api/crm/customers/:id', () => {
  it('returns 404 for unknown customer', async () => {
    prismaMock.customer.findUnique.mockResolvedValue(null);
    const res = await request(app).get('/api/crm/customers/nope');
    expect(res.status).toBe(404);
  });

  it('returns customer data', async () => {
    const res = await request(app).get('/api/crm/customers/cust-1');
    expect(res.status).toBe(200);
    expect(res.body.id).toBe('cust-1');
  });
});

describe('DELETE /api/crm/customers/:id', () => {
  it('soft-deletes customer', async () => {
    const res = await request(app).delete('/api/crm/customers/cust-1');
    expect(res.status).toBe(204);
    expect(prismaMock.customer.update).toHaveBeenCalledWith(
      expect.objectContaining({ data: { isActive: false } }),
    );
  });
});

describe('GET /api/crm/customers/:id/aging', () => {
  it('returns aging buckets', async () => {
    prismaMock.customer.findUnique.mockResolvedValue({
      ...mockCustomer,
      transactions: [
        { dueDate: new Date('2026-04-01'), totalAmount: 1000000, isPaid: false },
        { dueDate: new Date('2026-01-01'), totalAmount: 500000, isPaid: false },
      ],
    });

    const res = await request(app).get('/api/crm/customers/cust-1/aging');
    expect(res.status).toBe(200);
    expect(res.body).toHaveProperty('aging');
    expect(res.body.aging).toHaveProperty('current');
    expect(res.body.aging).toHaveProperty('days30');
    expect(res.body.aging).toHaveProperty('days60');
    expect(res.body.aging).toHaveProperty('days90plus');
    expect(res.body.aging).toHaveProperty('total');
  });
});

describe('GET /api/crm/customers/:id/reminder', () => {
  it('returns reminder message draft', async () => {
    prismaMock.customer.findUnique.mockResolvedValue({
      ...mockCustomer,
      businessProfile: { businessName: 'Tạp Hóa Lan' },
      transactions: [
        { dueDate: new Date('2026-04-15'), totalAmount: 2000000 },
      ],
    });

    const res = await request(app).get('/api/crm/customers/cust-1/reminder');
    expect(res.status).toBe(200);
    expect(res.body).toHaveProperty('message');
    expect(res.body).toHaveProperty('outstandingAmount');
    expect(typeof res.body.message).toBe('string');
  });
});

// ===========================================================================
// Supplier API tests
// ===========================================================================

describe('GET /api/crm/suppliers', () => {
  it('returns 400 if businessProfileId missing', async () => {
    const res = await request(app).get('/api/crm/suppliers');
    expect(res.status).toBe(400);
  });

  it('returns paginated supplier list', async () => {
    const res = await request(app).get('/api/crm/suppliers?businessProfileId=biz-1');
    expect(res.status).toBe(200);
    expect(res.body.data).toHaveLength(1);
  });
});

describe('POST /api/crm/suppliers', () => {
  it('creates supplier successfully', async () => {
    const res = await request(app)
      .post('/api/crm/suppliers')
      .send({ businessProfileId: 'biz-1', name: 'New Supplier' });
    expect(res.status).toBe(201);
  });
});

// ===========================================================================
// Aging aggregate reports
// ===========================================================================

describe('GET /api/crm/aging/ar', () => {
  it('returns 400 if businessProfileId missing', async () => {
    const res = await request(app).get('/api/crm/aging/ar');
    expect(res.status).toBe(400);
  });

  it('returns AR aging with totals', async () => {
    prismaMock.customer.findMany.mockResolvedValue([
      {
        ...mockCustomer,
        transactions: [
          { dueDate: new Date('2026-04-01'), totalAmount: 1000000, isPaid: false },
          { dueDate: new Date('2026-01-01'), totalAmount: 500000, isPaid: false },
        ],
      },
    ]);

    const res = await request(app).get('/api/crm/aging/ar?businessProfileId=biz-1');
    expect(res.status).toBe(200);
    expect(res.body).toHaveProperty('customers');
    expect(res.body).toHaveProperty('totals');
    expect(res.body.totals).toHaveProperty('total');
  });
});

describe('POST /api/crm/customers/import', () => {
  it('imports customers from CSV', async () => {
    prismaMock.customer.create.mockResolvedValue(mockCustomer);

    const csvContent = [
      'name,taxCode,phone,email,address,creditLimit,paymentTermDays',
      'Khách hàng A,0123456789,0901234567,a@test.com,Hà Nội,5000000,30',
      'Khách hàng B,9876543210,0912345678,b@test.com,TP.HCM,10000000,45',
    ].join('\n');

    const res = await request(app)
      .post('/api/crm/customers/import')
      .send({ businessProfileId: 'biz-1', csvContent });
    expect(res.status).toBe(200);
    expect(res.body).toHaveProperty('imported');
    expect(res.body.imported).toBe(2);
  });

  it('returns 400 if csvContent missing', async () => {
    const res = await request(app)
      .post('/api/crm/customers/import')
      .send({ businessProfileId: 'biz-1' });
    expect(res.status).toBe(400);
  });
});
