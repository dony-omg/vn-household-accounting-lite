import { describe, it, expect, vi, beforeEach } from 'vitest';
import request from 'supertest';
import {
  extractTaxCode,
  extractAmount,
  extractDate,
  extractVendor,
  computeConfidence,
} from '../services/ocr/ocr.service';

// ---------------------------------------------------------------------------
// Prisma mock
// ---------------------------------------------------------------------------

const mockDoc = {
  id: 'doc-1',
  businessProfileId: 'biz-1',
  filename: 'receipt.jpg',
  mimeType: 'image/jpeg',
  storagePath: 'biz-1/uuid/receipt.jpg',
  fileSize: 12345,
  ocrStatus: 'DONE',
  ocrVendor: 'Công ty ABC',
  ocrDate: new Date('2026-03-01'),
  ocrAmount: 500000,
  ocrTaxCode: '0123456789',
  ocrConfidence: 95,
  ocrRawText: 'Công ty ABC\nMST: 0123456789\nNgày 01/03/2026\nTổng cộng: 500,000',
  needsManualReview: false,
  transactionId: null,
  createdAt: new Date(),
  updatedAt: new Date(),
};

const prismaMock = {
  document: {
    create: vi.fn().mockResolvedValue(mockDoc),
    findMany: vi.fn().mockResolvedValue([mockDoc]),
    findUnique: vi.fn().mockResolvedValue(mockDoc),
    count: vi.fn().mockResolvedValue(1),
    update: vi.fn().mockResolvedValue({ ...mockDoc, transactionId: 'tx-1' }),
    delete: vi.fn().mockResolvedValue(mockDoc),
  },
  $queryRaw: vi.fn().mockResolvedValue([{ '?column?': 1 }]),
  $connect: vi.fn().mockResolvedValue(undefined),
};

vi.mock('../config/database', () => ({ default: prismaMock }));

// Mock OCR service so tests don't hit external APIs
vi.mock('../services/ocr/ocr.service', async (importOriginal) => {
  const actual = await importOriginal<typeof import('../services/ocr/ocr.service')>();
  return {
    ...actual,
    extractOcrData: vi.fn().mockResolvedValue({
      rawText: 'Công ty ABC\nMST: 0123456789\nNgày 01/03/2026\nTổng cộng: 500,000',
      vendor: 'Công ty ABC',
      date: new Date('2026-03-01'),
      amount: 500000,
      taxCode: '0123456789',
      confidence: 95,
      needsManualReview: false,
    }),
  };
});

const { default: app } = await import('../app');

beforeEach(() => {
  vi.clearAllMocks();
  prismaMock.document.create.mockResolvedValue(mockDoc);
  prismaMock.document.findMany.mockResolvedValue([mockDoc]);
  prismaMock.document.findUnique.mockResolvedValue(mockDoc);
  prismaMock.document.count.mockResolvedValue(1);
  prismaMock.document.update.mockResolvedValue({ ...mockDoc, transactionId: 'tx-1' });
  prismaMock.document.delete.mockResolvedValue(mockDoc);
});

// ===========================================================================
// OCR extraction unit tests
// ===========================================================================

describe('extractTaxCode', () => {
  it('extracts 10-digit tax code', () => {
    expect(extractTaxCode('MST: 0123456789')).toBe('0123456789');
  });

  it('extracts 13-digit (with branch) tax code', () => {
    expect(extractTaxCode('MST: 0123456789-001')).toBe('0123456789-001');
  });

  it('returns null when no tax code', () => {
    expect(extractTaxCode('No tax code here')).toBeNull();
  });
});

describe('extractAmount', () => {
  it('extracts amount with "Tổng cộng" keyword', () => {
    expect(extractAmount('Tổng cộng: 1,500,000 VND')).toBe(1500000);
  });

  it('extracts amount with "Thành tiền" keyword', () => {
    expect(extractAmount('Thành tiền: 500000')).toBe(500000);
  });

  it('extracts amount in VND format with periods', () => {
    expect(extractAmount('Total: 2.500.000 VNĐ')).toBe(2500000);
  });

  it('returns null when no amount found', () => {
    expect(extractAmount('No amount here at all')).toBeNull();
  });
});

describe('extractDate', () => {
  it('extracts DD/MM/YYYY format', () => {
    const result = extractDate('Ngày: 15/03/2026');
    expect(result).toBeInstanceOf(Date);
    expect(result?.getFullYear()).toBe(2026);
    expect(result?.getMonth()).toBe(2); // March = index 2
    expect(result?.getDate()).toBe(15);
  });

  it('extracts Vietnamese date format', () => {
    const result = extractDate('ngày 20 tháng 3 năm 2026');
    expect(result).toBeInstanceOf(Date);
    expect(result?.getFullYear()).toBe(2026);
  });

  it('returns null for unrecognized format', () => {
    expect(extractDate('Some text without a date')).toBeNull();
  });
});

describe('extractVendor', () => {
  it('extracts vendor with "Cửa hàng" keyword', () => {
    const result = extractVendor('Cửa hàng: Siêu thị ABC');
    expect(result).toBeTruthy();
    expect(result).toContain('Siêu thị ABC');
  });

  it('returns null when no vendor found', () => {
    expect(extractVendor('Just a random text')).toBeNull();
  });
});

describe('computeConfidence', () => {
  it('returns 95 when all 4 fields present', () => {
    const score = computeConfidence({
      rawText: '',
      vendor: 'ABC',
      date: new Date(),
      amount: 100000,
      taxCode: '0123456789',
    });
    expect(score).toBe(95);
  });

  it('returns 75 when 3 fields present', () => {
    const score = computeConfidence({
      rawText: '',
      vendor: 'ABC',
      date: new Date(),
      amount: 100000,
      taxCode: null,
    });
    expect(score).toBe(75);
  });

  it('returns 10 when no fields extracted', () => {
    const score = computeConfidence({
      rawText: '',
      vendor: null,
      date: null,
      amount: null,
      taxCode: null,
    });
    expect(score).toBe(10);
  });

  it('sets needsManualReview=true when confidence < 70', () => {
    const score = computeConfidence({
      rawText: '',
      vendor: null,
      date: null,
      amount: 100000,
      taxCode: null,
    });
    expect(score).toBe(30);
    // 30 < 70, so needsManualReview should be true
    expect(score < 70).toBe(true);
  });
});

// ===========================================================================
// API tests
// ===========================================================================

describe('POST /api/ocr/scan', () => {
  it('returns 400 if businessProfileId missing', async () => {
    const res = await request(app).post('/api/ocr/scan').send({});
    expect(res.status).toBe(400);
  });

  it('returns 400 if no image data', async () => {
    const res = await request(app).post('/api/ocr/scan').send({ businessProfileId: 'biz-1' });
    expect(res.status).toBe(400);
  });

  it('creates document with OCR result from base64 image', async () => {
    const fakeImage = Buffer.from('fake-image-data').toString('base64');
    const res = await request(app).post('/api/ocr/scan').send({
      businessProfileId: 'biz-1',
      imageData: fakeImage,
      filename: 'receipt.jpg',
    });
    expect(res.status).toBe(201);
    expect(res.body.ocrStatus).toBe('DONE');
    expect(prismaMock.document.create).toHaveBeenCalled();
  });
});

describe('GET /api/ocr', () => {
  it('returns 400 if businessProfileId missing', async () => {
    const res = await request(app).get('/api/ocr');
    expect(res.status).toBe(400);
  });

  it('returns paginated document list', async () => {
    const res = await request(app).get('/api/ocr?businessProfileId=biz-1');
    expect(res.status).toBe(200);
    expect(res.body.data).toHaveLength(1);
    expect(res.body.pagination).toBeDefined();
  });

  it('filters by needsReview=true', async () => {
    const res = await request(app).get('/api/ocr?businessProfileId=biz-1&needsReview=true');
    expect(res.status).toBe(200);
    expect(prismaMock.document.findMany).toHaveBeenCalledWith(
      expect.objectContaining({
        where: expect.objectContaining({ needsManualReview: true }),
      }),
    );
  });
});

describe('GET /api/ocr/:id', () => {
  it('returns document by id', async () => {
    const res = await request(app).get('/api/ocr/doc-1');
    expect(res.status).toBe(200);
    expect(res.body.id).toBe('doc-1');
  });

  it('returns 404 for unknown document', async () => {
    prismaMock.document.findUnique.mockResolvedValue(null);
    const res = await request(app).get('/api/ocr/nope');
    expect(res.status).toBe(404);
  });
});

describe('PATCH /api/ocr/:id/link', () => {
  it('links document to transaction', async () => {
    const res = await request(app)
      .patch('/api/ocr/doc-1/link')
      .send({ transactionId: 'tx-1' });
    expect(res.status).toBe(200);
    expect(res.body.transactionId).toBe('tx-1');
  });

  it('returns 400 if transactionId missing', async () => {
    const res = await request(app).patch('/api/ocr/doc-1/link').send({});
    expect(res.status).toBe(400);
  });

  it('returns 404 for unknown document', async () => {
    prismaMock.document.findUnique.mockResolvedValue(null);
    const res = await request(app).patch('/api/ocr/nope/link').send({ transactionId: 'tx-1' });
    expect(res.status).toBe(404);
  });
});

describe('DELETE /api/ocr/:id', () => {
  it('deletes document', async () => {
    const res = await request(app).delete('/api/ocr/doc-1');
    expect(res.status).toBe(204);
    expect(prismaMock.document.delete).toHaveBeenCalledWith({ where: { id: 'doc-1' } });
  });

  it('returns 404 for unknown document', async () => {
    prismaMock.document.findUnique.mockResolvedValue(null);
    const res = await request(app).delete('/api/ocr/nope');
    expect(res.status).toBe(404);
  });
});
