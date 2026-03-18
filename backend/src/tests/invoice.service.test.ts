/**
 * Unit tests for invoice.service.ts
 *
 * All Prisma calls are mocked; no DB required.
 */

import { describe, it, expect, vi, beforeEach } from 'vitest'

// ---------------------------------------------------------------------------
// Prisma mock — hoisted so factory can reference it
// ---------------------------------------------------------------------------

const prismaMockRef = vi.hoisted(() => {
  const mockEInvoice = {
    id: 'inv-1',
    businessProfileId: 'biz-1',
    taxPeriodId: null,
    provider: 'VNPT',
    status: 'DRAFT',
    invoiceSeries: '1C25TBN',
    invoiceTemplate: '01GTKT0/001',
    invoiceDate: new Date('2026-03-17'),
    sellerTaxCode: '0123456789',
    sellerName: 'Cửa hàng ABC',
    sellerAddress: '123 HCM',
    buyerTaxCode: '9876543210',
    buyerName: 'Công ty XYZ',
    buyerAddress: '456 HCM',
    buyerEmail: 'xyz@example.com',
    subtotal: 1000000,
    vatRate: 10,
    vatAmount: 100000,
    totalAmount: 1100000,
    description: 'Hàng hóa A',
    providerInvoiceId: null,
    invoiceNumber: null,
    xmlContent: null,
    gdtTransactionId: null,
    signedAt: null,
    submittedAt: null,
    acceptedAt: null,
    cancelledAt: null,
    cancellationReason: null,
    createdAt: new Date(),
    updatedAt: new Date(),
  }
  const mockAuditLog = {
    id: 'log-1',
    eInvoiceId: 'inv-1',
    action: 'CREATE',
    provider: 'VNPT',
    requestBody: null,
    responseBody: null,
    statusCode: 200,
    success: true,
    errorMessage: null,
    createdAt: new Date(),
  }
  return {
    eInvoice: {
      create: vi.fn().mockResolvedValue(mockEInvoice),
      update: vi.fn().mockResolvedValue({ ...mockEInvoice, status: 'SUBMITTED' }),
      findUniqueOrThrow: vi.fn().mockResolvedValue({ ...mockEInvoice, providerInvoiceId: 'prov-123', status: 'SUBMITTED', auditLogs: [mockAuditLog] }),
      findMany: vi.fn().mockResolvedValue([mockEInvoice]),
      count: vi.fn().mockResolvedValue(1),
    },
    eInvoiceAuditLog: {
      create: vi.fn().mockResolvedValue(mockAuditLog),
    },
    $queryRaw: vi.fn().mockResolvedValue([{ '?column?': 1 }]),
    $connect: vi.fn().mockResolvedValue(undefined),
    _mockEInvoice: mockEInvoice,
    _mockAuditLog: mockAuditLog,
  }
})

vi.mock('@prisma/client', () => ({
  PrismaClient: vi.fn(function PrismaClientMock() {
    return prismaMockRef
  }),
}))

const prismaMock = prismaMockRef

const mockEInvoice = {
  id: 'inv-1',
  businessProfileId: 'biz-1',
  taxPeriodId: null,
  provider: 'VNPT' as const,
  status: 'DRAFT' as const,
  invoiceSeries: '1C25TBN',
  invoiceTemplate: '01GTKT0/001',
  invoiceDate: new Date('2026-03-17'),
  sellerTaxCode: '0123456789',
  sellerName: 'Cửa hàng ABC',
  sellerAddress: '123 HCM',
  buyerTaxCode: '9876543210',
  buyerName: 'Công ty XYZ',
  buyerAddress: '456 HCM',
  buyerEmail: 'xyz@example.com',
  subtotal: 1000000,
  vatRate: 10,
  vatAmount: 100000,
  totalAmount: 1100000,
  description: 'Hàng hóa A',
  providerInvoiceId: null,
  invoiceNumber: null,
  xmlContent: null,
  gdtTransactionId: null,
  signedAt: null,
  submittedAt: null,
  acceptedAt: null,
  cancelledAt: null,
  cancellationReason: null,
  createdAt: new Date(),
  updatedAt: new Date(),
}

const mockAuditLog = prismaMock._mockAuditLog as typeof prismaMock._mockAuditLog

// Import after mock setup
const {
  registerProvider,
  getProvider,
  buildProvider,
  createAndSubmitInvoice,
  lookupInvoiceStatus,
  cancelInvoice,
  getInvoice,
  listInvoices,
} = await import('../services/invoice/invoice.service')

// ---------------------------------------------------------------------------
// Sample payload
// ---------------------------------------------------------------------------

const samplePayload = {
  invoiceTemplate: '01GTKT0/001',
  invoiceSeries: '1C25TBN',
  invoiceDate: new Date('2026-03-17'),
  seller: {
    taxCode: '0123456789',
    name: 'Cửa hàng ABC',
    address: '123 HCM',
    phone: '0901234567',
    email: 'abc@example.com',
  },
  buyer: {
    taxCode: '9876543210',
    name: 'Công ty XYZ',
    address: '456 HCM',
    email: 'xyz@example.com',
  },
  lineItems: [
    {
      lineNumber: 1,
      description: 'Hàng hóa A',
      unit: 'cái',
      quantity: 10,
      unitPrice: 100000,
      lineTotal: 1000000,
      vatRate: 10,
      vatAmount: 100000,
    },
  ],
  subtotal: 1000000,
  vatAmount: 100000,
  totalAmount: 1100000,
  paymentMethod: 'TM/CK',
}

// ---------------------------------------------------------------------------
// Mock provider
// ---------------------------------------------------------------------------

function makeMockProvider(overrides?: object) {
  return {
    providerName: 'VNPT' as const,
    createInvoice: vi.fn().mockResolvedValue({
      providerInvoiceId: 'prov-123',
      invoiceNumber: 'HĐ0001',
      signedXml: '<xml/>',
      rawResponse: '{"status":"ok"}',
    }),
    submitToGDT: vi.fn().mockResolvedValue({
      gdtTransactionId: 'gdt-001',
      rawResponse: '{"submitted":true}',
    }),
    lookupStatus: vi.fn().mockResolvedValue({
      status: 'ACCEPTED',
      invoiceNumber: 'HĐ0001',
      gdtTransactionId: 'gdt-001',
      rawResponse: '{"status":"ACCEPTED"}',
    }),
    cancelInvoice: vi.fn().mockResolvedValue({
      success: true,
      message: 'Cancelled',
      rawResponse: '{"cancelled":true}',
    }),
    ...overrides,
  }
}

beforeEach(() => {
  vi.clearAllMocks()
  prismaMock.eInvoice.create.mockResolvedValue(mockEInvoice)
  prismaMock.eInvoice.update.mockResolvedValue({ ...mockEInvoice, status: 'SUBMITTED', providerInvoiceId: 'prov-123', gdtTransactionId: 'gdt-001' })
  prismaMock.eInvoice.findUniqueOrThrow.mockResolvedValue({ ...mockEInvoice, providerInvoiceId: 'prov-123', status: 'SUBMITTED', auditLogs: [mockAuditLog] })
  prismaMock.eInvoice.findMany.mockResolvedValue([mockEInvoice])
  prismaMock.eInvoice.count.mockResolvedValue(1)
  prismaMock.eInvoiceAuditLog.create.mockResolvedValue(mockAuditLog)
})

// ===========================================================================
// registerProvider / getProvider
// ===========================================================================

describe('registerProvider / getProvider', () => {
  it('registers and retrieves a provider', () => {
    const provider = makeMockProvider()
    registerProvider('biz-reg-test', provider as any)
    const retrieved = getProvider('biz-reg-test')
    expect(retrieved.providerName).toBe('VNPT')
  })

  it('throws for unregistered business', () => {
    expect(() => getProvider('unknown-business-xyz')).toThrow('No e-invoice provider configured')
  })

  it('overwrites existing provider registration', () => {
    const p1 = makeMockProvider()
    const p2 = { ...makeMockProvider(), providerName: 'VIETTEL_S' as const }
    registerProvider('biz-overwrite', p1 as any)
    registerProvider('biz-overwrite', p2 as any)
    const retrieved = getProvider('biz-overwrite')
    expect(retrieved.providerName).toBe('VIETTEL_S')
  })
})

// ===========================================================================
// buildProvider
// ===========================================================================

describe('buildProvider', () => {
  const cfg = { baseUrl: 'https://test.com', username: 'u', password: 'p', taxCode: '0123456789' }

  it('builds VNPT adapter', () => {
    const p = buildProvider('VNPT', cfg)
    expect(p.providerName).toBe('VNPT')
  })

  it('builds VIETTEL_S adapter', () => {
    const p = buildProvider('VIETTEL_S', cfg)
    expect(p.providerName).toBe('VIETTEL_S')
  })

  it('builds MISA_AMIS adapter', () => {
    const p = buildProvider('MISA_AMIS', cfg)
    expect(p.providerName).toBe('MISA_AMIS')
  })

  it('throws for unknown provider type', () => {
    expect(() => buildProvider('UNKNOWN' as any, cfg)).toThrow()
  })
})

// ===========================================================================
// createAndSubmitInvoice
// ===========================================================================

describe('createAndSubmitInvoice', () => {
  it('creates DRAFT, submits, and returns SUBMITTED invoice', async () => {
    const provider = makeMockProvider()
    registerProvider('biz-create-1', provider as any)

    const result = await createAndSubmitInvoice({
      businessProfileId: 'biz-create-1',
      provider: 'VNPT',
      payload: samplePayload,
    })

    expect(prismaMock.eInvoice.create).toHaveBeenCalledOnce()
    expect(provider.createInvoice).toHaveBeenCalledOnce()
    expect(provider.submitToGDT).toHaveBeenCalledWith('prov-123')
    expect(prismaMock.eInvoiceAuditLog.create).toHaveBeenCalled()
    expect(result).toBeDefined()
  })

  it('creates invoice with optional taxPeriodId', async () => {
    const provider = makeMockProvider()
    registerProvider('biz-create-2', provider as any)

    await createAndSubmitInvoice({
      businessProfileId: 'biz-create-2',
      taxPeriodId: 'period-1',
      provider: 'VNPT',
      payload: samplePayload,
    })

    expect(prismaMock.eInvoice.create).toHaveBeenCalledWith(
      expect.objectContaining({ data: expect.objectContaining({ taxPeriodId: 'period-1' }) })
    )
  })

  it('logs failure and throws when createInvoice fails', async () => {
    const provider = makeMockProvider({
      createInvoice: vi.fn().mockRejectedValue(new Error('Provider error')),
    })
    registerProvider('biz-create-fail', provider as any)

    await expect(
      createAndSubmitInvoice({
        businessProfileId: 'biz-create-fail',
        provider: 'VNPT',
        payload: samplePayload,
      })
    ).rejects.toThrow('Invoice creation failed')

    expect(prismaMock.eInvoiceAuditLog.create).toHaveBeenCalledWith(
      expect.objectContaining({ data: expect.objectContaining({ success: false }) })
    )
    expect(prismaMock.eInvoice.update).toHaveBeenCalledWith(
      expect.objectContaining({ data: expect.objectContaining({ status: 'REJECTED' }) })
    )
  })

  it('returns DRAFT invoice when GDT submit fails (can be retried)', async () => {
    const provider = makeMockProvider({
      submitToGDT: vi.fn().mockRejectedValue(new Error('GDT unavailable')),
    })
    registerProvider('biz-gdt-fail', provider as any)

    const result = await createAndSubmitInvoice({
      businessProfileId: 'biz-gdt-fail',
      provider: 'VNPT',
      payload: samplePayload,
    })

    // Returns original draft record (not updated to SUBMITTED)
    expect(result.id).toBe('inv-1')
    expect(prismaMock.eInvoiceAuditLog.create).toHaveBeenCalledWith(
      expect.objectContaining({ data: expect.objectContaining({ action: 'SUBMIT', success: false }) })
    )
  })

  it('handles lineItems with no vatRate gracefully', async () => {
    const provider = makeMockProvider()
    registerProvider('biz-no-vat', provider as any)

    const payloadNoVat = {
      ...samplePayload,
      lineItems: [{ ...samplePayload.lineItems[0], vatRate: undefined as any }],
    }

    await createAndSubmitInvoice({
      businessProfileId: 'biz-no-vat',
      provider: 'VNPT',
      payload: payloadNoVat,
    })

    expect(prismaMock.eInvoice.create).toHaveBeenCalledWith(
      expect.objectContaining({ data: expect.objectContaining({ vatRate: 10 }) }) // fallback to 10
    )
  })
})

// ===========================================================================
// lookupInvoiceStatus
// ===========================================================================

describe('lookupInvoiceStatus', () => {
  it('looks up status and syncs ACCEPTED to DB', async () => {
    const provider = makeMockProvider()
    registerProvider('biz-1', provider as any)

    const result = await lookupInvoiceStatus('inv-1')

    expect(provider.lookupStatus).toHaveBeenCalledWith('prov-123')
    expect(prismaMock.eInvoice.update).toHaveBeenCalledWith(
      expect.objectContaining({ data: expect.objectContaining({ status: 'ACCEPTED' }) })
    )
    expect(result.providerStatus.status).toBe('ACCEPTED')
  })

  it('throws when invoice has no providerInvoiceId', async () => {
    prismaMock.eInvoice.findUniqueOrThrow.mockResolvedValueOnce({
      ...mockEInvoice,
      providerInvoiceId: null,
    })
    const provider = makeMockProvider()
    registerProvider('biz-1', provider as any)

    await expect(lookupInvoiceStatus('inv-no-prov')).rejects.toThrow('Invoice has no provider ID')
  })

  it('maps REJECTED status correctly', async () => {
    const provider = makeMockProvider({
      lookupStatus: vi.fn().mockResolvedValue({
        status: 'REJECTED',
        invoiceNumber: null,
        gdtTransactionId: null,
        rawResponse: '{}',
      }),
    })
    registerProvider('biz-1', provider as any)

    await lookupInvoiceStatus('inv-1')

    expect(prismaMock.eInvoice.update).toHaveBeenCalledWith(
      expect.objectContaining({ data: expect.objectContaining({ status: 'REJECTED' }) })
    )
  })

  it('maps PENDING status to SUBMITTED', async () => {
    const provider = makeMockProvider({
      lookupStatus: vi.fn().mockResolvedValue({
        status: 'PENDING',
        invoiceNumber: null,
        gdtTransactionId: null,
        rawResponse: '{}',
      }),
    })
    registerProvider('biz-1', provider as any)

    await lookupInvoiceStatus('inv-1')

    expect(prismaMock.eInvoice.update).toHaveBeenCalledWith(
      expect.objectContaining({ data: expect.objectContaining({ status: 'SUBMITTED' }) })
    )
  })

  it('keeps existing status for unknown status code', async () => {
    const provider = makeMockProvider({
      lookupStatus: vi.fn().mockResolvedValue({
        status: 'UNKNOWN_STATUS',
        invoiceNumber: null,
        gdtTransactionId: null,
        rawResponse: '{}',
      }),
    })
    registerProvider('biz-1', provider as any)

    await lookupInvoiceStatus('inv-1')

    // Falls back to existing status from DB
    expect(prismaMock.eInvoice.update).toHaveBeenCalledWith(
      expect.objectContaining({ data: expect.objectContaining({ status: 'SUBMITTED' }) })
    )
  })
})

// ===========================================================================
// cancelInvoice
// ===========================================================================

describe('cancelInvoice', () => {
  it('cancels a SUBMITTED invoice', async () => {
    const provider = makeMockProvider()
    registerProvider('biz-1', provider as any)

    const result = await cancelInvoice('inv-1', 'Duplicate invoice')

    expect(provider.cancelInvoice).toHaveBeenCalledWith('prov-123', 'Duplicate invoice')
    expect(prismaMock.eInvoice.update).toHaveBeenCalledWith(
      expect.objectContaining({ data: expect.objectContaining({ status: 'CANCELLED', cancellationReason: 'Duplicate invoice' }) })
    )
    expect(result).toBeDefined()
  })

  it('throws when invoice has no providerInvoiceId', async () => {
    prismaMock.eInvoice.findUniqueOrThrow.mockResolvedValueOnce({
      ...mockEInvoice,
      providerInvoiceId: null,
    })

    await expect(cancelInvoice('inv-no-prov', 'reason')).rejects.toThrow('has no provider ID')
  })

  it('throws when invoice is already CANCELLED', async () => {
    prismaMock.eInvoice.findUniqueOrThrow.mockResolvedValueOnce({
      ...mockEInvoice,
      providerInvoiceId: 'prov-123',
      status: 'CANCELLED',
    })
    const provider = makeMockProvider()
    registerProvider('biz-1', provider as any)

    await expect(cancelInvoice('inv-1', 'reason')).rejects.toThrow('already in status CANCELLED')
  })

  it('throws when invoice is in DRAFT status', async () => {
    prismaMock.eInvoice.findUniqueOrThrow.mockResolvedValueOnce({
      ...mockEInvoice,
      providerInvoiceId: 'prov-123',
      status: 'DRAFT',
    })
    const provider = makeMockProvider()
    registerProvider('biz-1', provider as any)

    await expect(cancelInvoice('inv-1', 'reason')).rejects.toThrow('already in status DRAFT')
  })

  it('throws when provider rejects cancellation', async () => {
    const provider = makeMockProvider({
      cancelInvoice: vi.fn().mockResolvedValue({
        success: false,
        message: 'Cannot cancel after acceptance',
        rawResponse: '{}',
      }),
    })
    registerProvider('biz-1', provider as any)

    await expect(cancelInvoice('inv-1', 'reason')).rejects.toThrow('Cancellation rejected')
  })

  it('logs cancellation audit trail', async () => {
    const provider = makeMockProvider()
    registerProvider('biz-1', provider as any)

    await cancelInvoice('inv-1', 'Test reason')

    expect(prismaMock.eInvoiceAuditLog.create).toHaveBeenCalledWith(
      expect.objectContaining({ data: expect.objectContaining({ action: 'CANCEL', success: true }) })
    )
  })
})

// ===========================================================================
// getInvoice
// ===========================================================================

describe('getInvoice', () => {
  it('returns invoice with audit logs', async () => {
    prismaMock.eInvoice.findUniqueOrThrow.mockResolvedValueOnce({
      ...mockEInvoice,
      auditLogs: [mockAuditLog],
    })

    const result = await getInvoice('inv-1')

    expect(prismaMock.eInvoice.findUniqueOrThrow).toHaveBeenCalledWith({
      where: { id: 'inv-1' },
      include: { auditLogs: { orderBy: { createdAt: 'asc' } } },
    })
    expect(result.auditLogs).toHaveLength(1)
  })
})

// ===========================================================================
// listInvoices
// ===========================================================================

describe('listInvoices', () => {
  it('returns paginated invoices for a business', async () => {
    const result = await listInvoices({ businessProfileId: 'biz-1' })

    expect(prismaMock.eInvoice.findMany).toHaveBeenCalledWith(
      expect.objectContaining({ where: expect.objectContaining({ businessProfileId: 'biz-1' }) })
    )
    expect(result.invoices).toHaveLength(1)
    expect(result.total).toBe(1)
    expect(result.page).toBe(1)
    expect(result.pageSize).toBe(20)
  })

  it('filters by status', async () => {
    await listInvoices({ businessProfileId: 'biz-1', status: 'SUBMITTED' as any })

    expect(prismaMock.eInvoice.findMany).toHaveBeenCalledWith(
      expect.objectContaining({ where: expect.objectContaining({ status: 'SUBMITTED' }) })
    )
  })

  it('filters by date range', async () => {
    const from = new Date('2026-01-01')
    const to = new Date('2026-03-31')
    await listInvoices({ businessProfileId: 'biz-1', from, to })

    expect(prismaMock.eInvoice.findMany).toHaveBeenCalledWith(
      expect.objectContaining({
        where: expect.objectContaining({
          invoiceDate: { gte: from, lte: to },
        }),
      })
    )
  })

  it('uses custom page and pageSize', async () => {
    await listInvoices({ businessProfileId: 'biz-1', page: 2, pageSize: 5 })

    expect(prismaMock.eInvoice.findMany).toHaveBeenCalledWith(
      expect.objectContaining({ skip: 5, take: 5 })
    )
    expect((await listInvoices({ businessProfileId: 'biz-1', page: 2, pageSize: 5 })).page).toBe(2)
  })
})
