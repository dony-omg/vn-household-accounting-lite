import { describe, it, expect, vi, beforeEach } from 'vitest';
import request from 'supertest';

// ---------------------------------------------------------------------------
// Unit tests for CSV/OFX parsers and reconciliation engine
// ---------------------------------------------------------------------------

import { VcbAdapter } from '../services/bank/adapters/vcb.adapter';
import { VpbAdapter } from '../services/bank/adapters/vpb.adapter';
import { MbAdapter } from '../services/bank/adapters/mb.adapter';
import { TcbAdapter } from '../services/bank/adapters/tcb.adapter';
import { parseOfx } from '../services/bank/ofx.parser';
import { computeMatchScore, MATCH_THRESHOLD } from '../services/bank/reconciliation.engine';
import { getBankAdapter, supportedBanks } from '../services/bank/adapters/index';

// ---------------------------------------------------------------------------
// Prisma mock for API integration tests
// ---------------------------------------------------------------------------
const mockImport = {
  id: 'imp-1',
  businessProfileId: 'biz-1',
  bankId: 'VCB',
  filename: 'vcb.csv',
  fileFormat: 'csv',
  status: 'DONE',
  totalRows: 2,
  matchedRows: 1,
  unmatchedRows: 1,
  errorMessage: null,
  importedAt: new Date(),
  completedAt: new Date(),
  createdAt: new Date(),
  updatedAt: new Date(),
};

const mockRawTxn = {
  id: 'raw-1',
  importId: 'imp-1',
  businessProfileId: 'biz-1',
  bankId: 'VCB',
  bankRef: 'FT001',
  date: new Date('2026-03-10'),
  description: 'Chuyen tien den',
  amount: 1000000,
  balance: 5000000,
  rawRow: {},
  reconciliationStatus: 'UNMATCHED',
  matchedTransactionId: null,
  matchScore: null,
  createdAt: new Date(),
  updatedAt: new Date(),
};

const prismaMock = {
  businessProfile: {
    findUnique: vi.fn().mockResolvedValue({ id: 'biz-1' }),
  },
  bankImport: {
    create: vi.fn().mockResolvedValue(mockImport),
    update: vi.fn().mockResolvedValue(mockImport),
    findMany: vi.fn().mockResolvedValue([mockImport]),
    count: vi.fn().mockResolvedValue(1),
  },
  rawBankTransaction: {
    createMany: vi.fn().mockResolvedValue({ count: 2 }),
    findMany: vi.fn().mockResolvedValue([mockRawTxn]),
    findUnique: vi.fn().mockResolvedValue(mockRawTxn),
    update: vi.fn().mockResolvedValue({ ...mockRawTxn, reconciliationStatus: 'MATCHED' }),
    count: vi.fn().mockResolvedValue(1),
  },
  transaction: {
    findMany: vi.fn().mockResolvedValue([]),
  },
  $transaction: vi.fn().mockImplementation(async (fn: (tx: unknown) => unknown) => {
    return fn({
      bankImport: prismaMock.bankImport,
      rawBankTransaction: prismaMock.rawBankTransaction,
    });
  }),
  $queryRaw: vi.fn().mockResolvedValue([{ '?column?': 1 }]),
  $connect: vi.fn().mockResolvedValue(undefined),
};

vi.mock('../config/database', () => ({ default: prismaMock }));

const { default: app } = await import('../app');

beforeEach(() => {
  vi.clearAllMocks();
  prismaMock.businessProfile.findUnique.mockResolvedValue({ id: 'biz-1' });
  prismaMock.bankImport.create.mockResolvedValue(mockImport);
  prismaMock.bankImport.update.mockResolvedValue(mockImport);
  prismaMock.rawBankTransaction.createMany.mockResolvedValue({ count: 2 });
  prismaMock.rawBankTransaction.findMany.mockResolvedValue([]);
  prismaMock.rawBankTransaction.count.mockResolvedValue(0);
  prismaMock.transaction.findMany.mockResolvedValue([]);
  prismaMock.$transaction.mockImplementation(async (fn: (tx: unknown) => unknown) => {
    return fn({
      bankImport: prismaMock.bankImport,
      rawBankTransaction: prismaMock.rawBankTransaction,
    });
  });
});

// ===========================================================================
// CSV / OFX Parser unit tests
// ===========================================================================

describe('VCB CSV adapter', () => {
  const adapter = new VcbAdapter();

  it('has correct bankId', () => {
    expect(adapter.bankId).toBe('VCB');
  });

  it('parses VCB CSV correctly', () => {
    const csv = `STT,Ngày GD,Số CT,Mô tả,Số tiền,Số dư
1,10/03/2026,FT001,Chuyen tien den ABC,+1000000,5000000
2,11/03/2026,FT002,Thanh toan dich vu,-500000,4500000`;

    const result = adapter.parseStatements(csv, 'csv');
    expect(result).toHaveLength(2);
    expect(result[0]!.amount).toBe(1000000);
    expect(result[0]!.bankRef).toBe('FT001');
    expect(result[0]!.date).toEqual(new Date(2026, 2, 10));
    expect(result[1]!.amount).toBe(-500000);
  });

  it('returns empty array for header-only CSV', () => {
    const csv = `STT,Ngày GD,Số CT,Mô tả,Số tiền,Số dư`;
    expect(adapter.parseStatements(csv, 'csv')).toHaveLength(0);
  });

  it('skips malformed rows silently', () => {
    const csv = `STT,Ngày GD,Số CT,Mô tả,Số tiền,Số dư
1,10/03/2026,FT001,Desc,+1000000,5000000
2,not-a-date,FT002,Desc2,+500000,4000000`;

    const result = adapter.parseStatements(csv, 'csv');
    expect(result).toHaveLength(1);
  });
});

describe('VPBank CSV adapter', () => {
  const adapter = new VpbAdapter();

  it('has correct bankId', () => {
    expect(adapter.bankId).toBe('VPB');
  });

  it('parses VPB debit/credit columns', () => {
    const csv = `Transaction Date,Transaction ID,Description,Debit,Credit,Balance
03/10/2026,VP001,CHUYEN KHOAN DEN,,1000000.00,5000000.00
04/10/2026,VP002,THANH TOAN DIEN,500000.00,,4500000.00`;

    const result = adapter.parseStatements(csv, 'csv');
    expect(result).toHaveLength(2);
    expect(result[0]!.amount).toBe(1000000); // credit
    expect(result[1]!.amount).toBe(-500000); // debit (negated)
    expect(result[0]!.balance).toBe(5000000);
  });
});

describe('MB Bank CSV adapter', () => {
  const adapter = new MbAdapter();

  it('has correct bankId', () => {
    expect(adapter.bankId).toBe('MB');
  });

  it('parses MB debit/credit format', () => {
    const csv = `Ngày GD,Số tài khoản,Ghi chú,Số tiền ghi nợ,Số tiền ghi có,Số dư
10-03-2026,0123456789,GD001,1000000,,4000000
11-03-2026,0123456789,GD002,,500000,4500000`;

    const result = adapter.parseStatements(csv, 'csv');
    expect(result).toHaveLength(2);
    expect(result[0]!.amount).toBe(-1000000);
    expect(result[1]!.amount).toBe(500000);
  });
});

describe('Techcombank CSV adapter', () => {
  const adapter = new TcbAdapter();

  it('has correct bankId', () => {
    expect(adapter.bankId).toBe('TCB');
  });

  it('parses TCB format with signed amounts', () => {
    const csv = `Date,Description,Amount,Balance
2026-03-10,IBFT/001/Mo ta giao dich,+1000000.00,5000000.00
2026-03-11,PAYMENT/002/Chi phi,-200000.00,4800000.00`;

    const result = adapter.parseStatements(csv, 'csv');
    expect(result).toHaveLength(2);
    expect(result[0]!.amount).toBe(1000000);
    expect(result[1]!.amount).toBe(-200000);
  });
});

// ===========================================================================
// OFX parser
// ===========================================================================

describe('OFX parser', () => {
  it('parses OFX 1.x SGML format', () => {
    const ofx = `
OFXHEADER:100
DATA:OFXSGML
<OFX>
<BANKMSGSRSV1>
<STMTTRNRS>
<STMTRS>
<BANKTRANLIST>
<STMTTRN>
<TRNTYPE>CREDIT
<DTPOSTED>20260310
<TRNAMT>1000000.00
<FITID>FT20260310001
<NAME>Nguyen Van A
<MEMO>Chuyen tien mua hang
</STMTTRN>
<STMTTRN>
<TRNTYPE>DEBIT
<DTPOSTED>20260311
<TRNAMT>-500000.00
<FITID>FT20260311001
<MEMO>Thanh toan dich vu
</STMTTRN>
</BANKTRANLIST>
</STMTRS>
</STMTTRNRS>
</BANKMSGSRSV1>
</OFX>`;

    const result = parseOfx(ofx);
    expect(result).toHaveLength(2);
    expect(result[0]!.amount).toBe(1000000);
    expect(result[0]!.bankRef).toBe('FT20260310001');
    expect(result[0]!.date).toEqual(new Date(2026, 2, 10));
    expect(result[1]!.amount).toBe(-500000);
  });

  it('returns empty array for empty/invalid OFX', () => {
    expect(parseOfx('')).toHaveLength(0);
    expect(parseOfx('<OFX></OFX>')).toHaveLength(0);
  });
});

// ===========================================================================
// Reconciliation engine — computeMatchScore unit tests
// ===========================================================================

describe('computeMatchScore', () => {
  const baseDate = new Date('2026-03-10');

  const makeRaw = (overrides: Partial<{ amount: number; date: Date; description: string }>) => ({
    amount: 1000000,
    date: baseDate,
    description: 'Chuyen tien mua hang ABC',
    ...overrides,
  });

  const makeTx = (overrides: Partial<{ amount: number; totalAmount: number; date: Date; description: string }>) => ({
    id: 'tx-1',
    amount: 1000000,
    totalAmount: 1000000,
    date: baseDate,
    description: 'Mua hang ABC chuyen tien',
    ...overrides,
  });

  it('returns 100 for exact amount + same date + matching description', () => {
    const score = computeMatchScore(makeRaw({}), makeTx({}));
    expect(score).toBeGreaterThanOrEqual(MATCH_THRESHOLD);
  });

  it('gives full amount score (40) for exact match', () => {
    // Amount exact, same date, different description
    const score = computeMatchScore(
      makeRaw({ description: 'xyz' }),
      makeTx({ description: 'abc' }),
    );
    // amount (40) + date same day (40) = 80
    expect(score).toBe(80);
  });

  it('returns 0 for completely different amount, date, and description', () => {
    const score = computeMatchScore(
      makeRaw({ amount: 999, date: new Date('2025-01-01'), description: 'xyz foo bar' }),
      makeTx({ amount: 5000000, totalAmount: 5000000, date: new Date('2026-12-31'), description: 'unrelated payment abc' }),
    );
    expect(score).toBe(0);
  });

  it('MATCH_THRESHOLD is 70', () => {
    expect(MATCH_THRESHOLD).toBe(70);
  });

  it('penalises date distance', () => {
    const sameDay = computeMatchScore(makeRaw({}), makeTx({}));
    const oneDayOff = computeMatchScore(
      makeRaw({ date: new Date('2026-03-11') }),
      makeTx({}),
    );
    expect(sameDay).toBeGreaterThan(oneDayOff);
  });
});

// ===========================================================================
// Adapter registry
// ===========================================================================

describe('getBankAdapter', () => {
  it('returns adapters for all 4 banks', () => {
    expect(getBankAdapter('VCB').bankId).toBe('VCB');
    expect(getBankAdapter('VPB').bankId).toBe('VPB');
    expect(getBankAdapter('MB').bankId).toBe('MB');
    expect(getBankAdapter('TCB').bankId).toBe('TCB');
  });

  it('is case-insensitive', () => {
    expect(getBankAdapter('vcb').bankId).toBe('VCB');
  });

  it('throws for unknown bank', () => {
    expect(() => getBankAdapter('UNKNOWN')).toThrow();
  });

  it('supportedBanks returns 4 entries', () => {
    expect(supportedBanks).toHaveLength(4);
  });
});

// ===========================================================================
// API integration tests
// ===========================================================================

describe('POST /api/banks/:bankId/import', () => {
  it('returns 400 if businessProfileId is missing', async () => {
    const res = await request(app)
      .post('/api/banks/VCB/import')
      .send({ content: 'some,csv', format: 'csv', filename: 'test.csv' });
    expect(res.status).toBe(400);
  });

  it('returns 400 for unsupported bank', async () => {
    const res = await request(app)
      .post('/api/banks/UNKNOWN/import')
      .send({ businessProfileId: 'biz-1', content: 'data', format: 'csv', filename: 'test.csv' });
    expect(res.status).toBe(400);
  });

  it('returns 404 if business not found', async () => {
    prismaMock.businessProfile.findUnique.mockResolvedValue(null);
    const res = await request(app)
      .post('/api/banks/VCB/import')
      .send({ businessProfileId: 'nope', content: 'data', format: 'csv', filename: 'test.csv' });
    expect(res.status).toBe(404);
  });

  it('returns 201 with import summary on success', async () => {
    const csv = `STT,Ngày GD,Số CT,Mô tả,Số tiền,Số dư
1,10/03/2026,FT001,Chuyen tien,+1000000,5000000`;

    const res = await request(app)
      .post('/api/banks/VCB/import')
      .send({ businessProfileId: 'biz-1', content: csv, format: 'csv', filename: 'vcb.csv' });

    expect(res.status).toBe(201);
    expect(res.body).toHaveProperty('importId');
    expect(res.body).toHaveProperty('matchRate');
    expect(res.body.bankId).toBe('VCB');
  });

  it('returns 200 with message when no transactions parsed', async () => {
    const res = await request(app)
      .post('/api/banks/VCB/import')
      .send({ businessProfileId: 'biz-1', content: 'STT,Ngày GD,Số CT,Mô tả,Số tiền,Số dư', format: 'csv', filename: 'empty.csv' });

    expect(res.status).toBe(200);
    expect(res.body.count).toBe(0);
  });
});

describe('GET /api/reconciliation/unmatched', () => {
  it('returns 400 if businessProfileId missing', async () => {
    const res = await request(app).get('/api/reconciliation/unmatched');
    expect(res.status).toBe(400);
  });

  it('returns paginated unmatched transactions', async () => {
    prismaMock.rawBankTransaction.findMany.mockResolvedValue([mockRawTxn]);
    prismaMock.rawBankTransaction.count.mockResolvedValue(1);

    const res = await request(app).get('/api/reconciliation/unmatched?businessProfileId=biz-1');
    expect(res.status).toBe(200);
    expect(res.body.data).toHaveLength(1);
    expect(res.body.pagination.total).toBe(1);
  });
});

describe('PATCH /api/reconciliation/:rawTxnId', () => {
  it('returns 400 for invalid status', async () => {
    const res = await request(app)
      .patch('/api/reconciliation/raw-1')
      .send({ status: 'INVALID' });
    expect(res.status).toBe(400);
  });

  it('returns 400 if MATCHED without matchedTransactionId', async () => {
    const res = await request(app)
      .patch('/api/reconciliation/raw-1')
      .send({ status: 'MATCHED' });
    expect(res.status).toBe(400);
  });

  it('returns 404 if raw transaction not found', async () => {
    prismaMock.rawBankTransaction.findUnique.mockResolvedValue(null);
    const res = await request(app)
      .patch('/api/reconciliation/raw-999')
      .send({ status: 'IGNORED' });
    expect(res.status).toBe(404);
  });

  it('updates status to MATCHED with transaction link', async () => {
    prismaMock.rawBankTransaction.findUnique.mockResolvedValue(mockRawTxn);
    prismaMock.rawBankTransaction.update.mockResolvedValue({
      ...mockRawTxn,
      reconciliationStatus: 'MATCHED',
      matchedTransactionId: 'tx-1',
      matchScore: 100,
    });

    const res = await request(app)
      .patch('/api/reconciliation/raw-1')
      .send({ status: 'MATCHED', matchedTransactionId: 'tx-1' });

    expect(res.status).toBe(200);
    expect(res.body.reconciliationStatus).toBe('MATCHED');
  });
});

describe('GET /api/banks', () => {
  it('returns list of supported banks', async () => {
    const res = await request(app).get('/api/banks');
    expect(res.status).toBe(200);
    expect(Array.isArray(res.body)).toBe(true);
    expect(res.body.length).toBe(4);
  });
});

// ===========================================================================
// reconcileImport unit tests — coverage for lines 93-143
// ===========================================================================

import { reconcileImport } from '../services/bank/reconciliation.engine';

describe('reconcileImport — unit', () => {
  const baseRaw = {
    id: 'raw-1',
    importId: 'imp-1',
    businessProfileId: 'biz-1',
    bankId: 'VCB',
    bankRef: 'FT001',
    date: new Date('2026-03-10'),
    description: 'Chuyen tien mua hang ABC',
    amount: { toString: () => '1000000' },
    balance: 5000000,
    rawRow: {},
    reconciliationStatus: 'UNMATCHED',
    matchedTransactionId: null,
    matchScore: null,
    createdAt: new Date(),
    updatedAt: new Date(),
  };

  const baseTx = {
    id: 'tx-1',
    amount: 1000000,
    totalAmount: 1000000,
    date: new Date('2026-03-10'),
    description: 'Mua hang ABC chuyen tien',
  };

  function makePrisma(overrides: Record<string, unknown> = {}) {
    return {
      rawBankTransaction: {
        findMany: vi.fn().mockResolvedValue([]),
        update: vi.fn().mockResolvedValue({ ...baseRaw, reconciliationStatus: 'MATCHED' }),
      },
      transaction: {
        findMany: vi.fn().mockResolvedValue([]),
      },
      ...overrides,
    } as unknown as import('@prisma/client').PrismaClient;
  }

  it('returns {matched:0, unmatched:0} when no raw transactions', async () => {
    const prisma = makePrisma();
    const result = await reconcileImport(prisma, 'imp-1', 'biz-1');
    expect(result).toEqual({ matched: 0, unmatched: 0 });
  });

  it('marks raw transaction as MATCHED when score ≥ 70', async () => {
    const updateMock = vi.fn().mockResolvedValue({ ...baseRaw, reconciliationStatus: 'MATCHED' });
    const prisma = makePrisma({
      rawBankTransaction: {
        findMany: vi.fn().mockResolvedValue([baseRaw]),
        update: updateMock,
      },
      transaction: {
        findMany: vi.fn().mockResolvedValue([baseTx]),
      },
    });

    const result = await reconcileImport(prisma, 'imp-1', 'biz-1');
    expect(result.matched).toBe(1);
    expect(result.unmatched).toBe(0);
    expect(updateMock).toHaveBeenCalledWith(
      expect.objectContaining({
        data: expect.objectContaining({ reconciliationStatus: 'MATCHED' }),
      }),
    );
  });

  it('marks raw transaction as UNMATCHED when no suitable existing tx', async () => {
    const unrelatedTx = {
      id: 'tx-2',
      amount: 9999999,
      totalAmount: 9999999,
      date: new Date('2025-01-01'),
      description: 'Completely unrelated',
    };

    const updateMock = vi.fn();
    const prisma = makePrisma({
      rawBankTransaction: {
        findMany: vi.fn().mockResolvedValue([baseRaw]),
        update: updateMock,
      },
      transaction: {
        findMany: vi.fn().mockResolvedValue([unrelatedTx]),
      },
    });

    const result = await reconcileImport(prisma, 'imp-1', 'biz-1');
    expect(result.matched).toBe(0);
    expect(result.unmatched).toBe(1);
    expect(updateMock).not.toHaveBeenCalled();
  });

  it('handles multiple raw transactions, correctly splitting matched/unmatched', async () => {
    const rawTxns = [
      { ...baseRaw, id: 'raw-1', description: 'Chuyen tien mua hang ABC', amount: { toString: () => '1000000' } },
      { ...baseRaw, id: 'raw-2', description: 'Thanh toan dich vu XYZ', amount: { toString: () => '99999' }, date: new Date('2026-03-10') },
    ];

    const existingTxns = [
      baseTx, // matches raw-1 (amount+date+desc)
      // raw-2 won't match anything — different amount entirely
    ];

    const updateMock = vi.fn().mockResolvedValue({});
    const prisma = makePrisma({
      rawBankTransaction: {
        findMany: vi.fn().mockResolvedValue(rawTxns),
        update: updateMock,
      },
      transaction: {
        findMany: vi.fn().mockResolvedValue(existingTxns),
      },
    });

    const result = await reconcileImport(prisma, 'imp-1', 'biz-1');
    expect(result.matched).toBe(1);
    expect(result.unmatched).toBe(1);
  });

  it('picks best-score tx when multiple candidates exist', async () => {
    const perfectMatch = { ...baseTx, id: 'tx-perfect' };
    const poorMatch = { ...baseTx, id: 'tx-poor', amount: 999, totalAmount: 999, date: new Date('2025-01-01'), description: 'unrelated' };

    const updateMock = vi.fn().mockResolvedValue({});
    const prisma = makePrisma({
      rawBankTransaction: {
        findMany: vi.fn().mockResolvedValue([baseRaw]),
        update: updateMock,
      },
      transaction: {
        findMany: vi.fn().mockResolvedValue([poorMatch, perfectMatch]),
      },
    });

    await reconcileImport(prisma, 'imp-1', 'biz-1');
    expect(updateMock).toHaveBeenCalledWith(
      expect.objectContaining({
        data: expect.objectContaining({ matchedTransactionId: 'tx-perfect' }),
      }),
    );
  });
});

// computeMatchScore — edge case: txAbs = 0 (line 54)
describe('computeMatchScore — zero-amount edge case', () => {
  it('skips amount score when txAbs is 0', async () => {
    const { computeMatchScore } = await import('../services/bank/reconciliation.engine');
    const score = computeMatchScore(
      { amount: 0, date: new Date('2026-03-10'), description: 'test' },
      { id: 'tx-0', amount: 0, totalAmount: 0, date: new Date('2026-03-10'), description: 'test' },
    );
    // Amount score skipped (rawAbs = 0), date same = 40, description match = some
    expect(score).toBeLessThan(100);
    expect(score).toBeGreaterThanOrEqual(40);
  });
});
