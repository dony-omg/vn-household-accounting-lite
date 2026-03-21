/**
 * invoice.service.unit.test.ts
 *
 * Unit tests for invoice.service.ts orchestration layer.
 * Mocks PrismaClient and the provider registry to exercise all
 * service functions without a real database or e-invoice provider.
 */

import { describe, it, expect, vi, beforeEach } from 'vitest'

// ---------------------------------------------------------------------------
// Hoisted mocks — vi.mock factories run before imports, so use vi.hoisted
// ---------------------------------------------------------------------------
const { prismaMock } = vi.hoisted(() => {
  const prismaMock = {
    eInvoice: {
      create: vi.fn(),
      update: vi.fn(),
      findUniqueOrThrow: vi.fn(),
      findMany: vi.fn(),
      count: vi.fn(),
    },
    eInvoiceAuditLog: {
      create: vi.fn(),
    },
  }
  return { prismaMock }
})

vi.mock('@prisma/client', () => {
  class MockPrismaClient {
    eInvoice = prismaMock.eInvoice
    eInvoiceAuditLog = prismaMock.eInvoiceAuditLog
  }
  return {
    PrismaClient: MockPrismaClient,
    EInvoiceProvider: {},
    EInvoiceStatus: {},
  }
})

import {
  registerProvider,
  getProvider,
  buildProvider,
  createAndSubmitInvoice,
  lookupInvoiceStatus,
  cancelInvoice,
  getInvoice,
  listInvoices,
} from '../services/invoice/invoice.service'
import type { CreateInvoicePayload, InvoiceProvider } from '../services/invoice/invoiceProvider.interface'

// ---------------------------------------------------------------------------
// Test fixtures
// ---------------------------------------------------------------------------

const mockEInvoice = {
  id: 'einv-001',
  businessProfileId: 'biz-001',
  taxPeriodId: 'tp-001',
  provider: 'VNPT' as const,
  status: 'DRAFT' as const,
  invoiceSeries: '1C25TBN',
  invoiceTemplate: '01GTKT0/001',
  invoiceDate: new Date('2026-03-17'),
  sellerTaxCode: '0123456789',
  sellerName: 'Cửa hàng ABC',
  sellerAddress: '123 Nguyễn Huệ',
  buyerTaxCode: '9876543210',
  buyerName: 'Công ty XYZ',
  buyerAddress: '456 Lê Lợi',
  buyerEmail: 'xyz@example.com',
  subtotal: 1_000_000,
  vatRate: 10,
  vatAmount: 100_000,
  totalAmount: 1_100_000,
  description: 'Hàng hóa A',
  providerInvoiceId: null as string | null,
  invoiceNumber: null as string | null,
  xmlContent: null as string | null,
  signedAt: null as Date | null,
  gdtTransactionId: null as string | null,
  submittedAt: null as Date | null,
  acceptedAt: null as Date | null,
  cancelledAt: null as Date | null,
  cancellationReason: null as string | null,
  auditLogs: [] as unknown[],
  createdAt: new Date(),
  updatedAt: new Date(),
}

const samplePayload: CreateInvoicePayload = {
  invoiceTemplate: '01GTKT0/001',
  invoiceSeries: '1C25TBN',
  invoiceDate: new Date('2026-03-17'),
  seller: {
    taxCode: '0123456789',
    name: 'Cửa hàng ABC',
    address: '123 Nguyễn Huệ, Q.1, TP.HCM',
    phone: '0901234567',
    email: 'abc@example.com',
  },
  buyer: {
    taxCode: '9876543210',
    name: 'Công ty XYZ',
    address: '456 Lê Lợi, Q.1, TP.HCM',
    email: 'xyz@example.com',
  },
  lineItems: [
    {
      lineNumber: 1,
      description: 'Hàng hóa A',
      unit: 'cái',
      quantity: 10,
      unitPrice: 100_000,
      lineTotal: 1_000_000,
      vatRate: 10,
      vatAmount: 100_000,
    },
  ],
  subtotal: 1_000_000,
  vatAmount: 100_000,
  totalAmount: 1_100_000,
  paymentMethod: 'TM/CK',
}

function makeMockProvider(overrides: Partial<InvoiceProvider> = {}): InvoiceProvider {
  return {
    providerName: 'VNPT',
    createInvoice: vi.fn().mockResolvedValue({
      providerInvoiceId: 'prov-inv-001',
      invoiceNumber: 'HĐ001',
      signedXml: '<signed/>',
      rawResponse: '{"ok":true}',
    }),
    submitToGDT: vi.fn().mockResolvedValue({
      gdtTransactionId: 'gdt-tx-001',
      rawResponse: '{"status":"ok"}',
    }),
    lookupStatus: vi.fn().mockResolvedValue({
      status: 'ACCEPTED',
      invoiceNumber: 'HĐ001',
      gdtTransactionId: 'gdt-tx-001',
      rawResponse: '{"status":"ACCEPTED"}',
    }),
    cancelInvoice: vi.fn().mockResolvedValue({
      success: true,
      message: 'Cancelled',
      rawResponse: '{"ok":true}',
    }),
    ...overrides,
  }
}

beforeEach(() => {
  vi.clearAllMocks()
  prismaMock.eInvoice.create.mockResolvedValue(mockEInvoice)
  prismaMock.eInvoice.update.mockResolvedValue({ ...mockEInvoice, status: 'SUBMITTED' })
  prismaMock.eInvoice.findUniqueOrThrow.mockResolvedValue(mockEInvoice)
  prismaMock.eInvoice.findMany.mockResolvedValue([mockEInvoice])
  prismaMock.eInvoice.count.mockResolvedValue(1)
  prismaMock.eInvoiceAuditLog.create.mockResolvedValue({ id: 'log-001' })
})

// ===========================================================================
// Provider registry
// ===========================================================================

describe('getProvider — throws when not registered', () => {
  it('throws for unknown businessProfileId', () => {
    expect(() => getProvider('no-such-business-' + Date.now())).toThrow(
      'No e-invoice provider configured'
    )
  })
})

describe('registerProvider + getProvider', () => {
  it('registers and retrieves a provider', () => {
    const provider = makeMockProvider()
    const bizId = 'biz-registry-' + Date.now()
    registerProvider(bizId, provider)
    expect(getProvider(bizId)).toBe(provider)
  })

  it('overwrites an existing provider registration', () => {
    const providerA = makeMockProvider({ providerName: 'VNPT' })
    const providerB = makeMockProvider({ providerName: 'VIETTEL_S' })
    const bizId = 'biz-overwrite-' + Date.now()
    registerProvider(bizId, providerA)
    registerProvider(bizId, providerB)
    expect(getProvider(bizId).providerName).toBe('VIETTEL_S')
  })
})

describe('buildProvider', () => {
  const config = { baseUrl: 'https://example.com', username: 'u', password: 'p', taxCode: '0000000000' }

  it('builds VNPT adapter', () => {
    expect(buildProvider('VNPT', config).providerName).toBe('VNPT')
  })

  it('builds VIETTEL_S adapter', () => {
    expect(buildProvider('VIETTEL_S', config).providerName).toBe('VIETTEL_S')
  })

  it('builds MISA_AMIS adapter', () => {
    expect(buildProvider('MISA_AMIS', config).providerName).toBe('MISA_AMIS')
  })

  it('throws for unknown provider type', () => {
    expect(() => buildProvider('INVALID' as never, config)).toThrow()
  })
})

// ===========================================================================
// createAndSubmitInvoice — happy path
// ===========================================================================

describe('createAndSubmitInvoice — happy path', () => {
  const bizId = 'biz-submit-happy-' + Date.now()
  let provider: InvoiceProvider

  beforeEach(() => {
    provider = makeMockProvider()
    registerProvider(bizId, provider)
    prismaMock.eInvoice.update
      .mockResolvedValueOnce({ ...mockEInvoice, providerInvoiceId: 'prov-inv-001' })
      .mockResolvedValueOnce({ ...mockEInvoice, status: 'SUBMITTED', providerInvoiceId: 'prov-inv-001' })
  })

  it('creates draft, calls provider, submits to GDT, returns SUBMITTED invoice', async () => {
    const result = await createAndSubmitInvoice({
      businessProfileId: bizId,
      taxPeriodId: 'tp-001',
      provider: 'VNPT',
      payload: samplePayload,
    })

    expect(prismaMock.eInvoice.create).toHaveBeenCalledOnce()
    expect(prismaMock.eInvoice.update).toHaveBeenCalledTimes(2)
    expect(prismaMock.eInvoiceAuditLog.create).toHaveBeenCalledTimes(2)
    expect(result.status).toBe('SUBMITTED')
  })

  it('persists draft with DRAFT status initially', async () => {
    await createAndSubmitInvoice({ businessProfileId: bizId, provider: 'VNPT', payload: samplePayload })
    const createArg = prismaMock.eInvoice.create.mock.calls[0]![0] as { data: { status: string } }
    expect(createArg.data.status).toBe('DRAFT')
  })

  it('defaults vatRate to 10 when lineItems is empty', async () => {
    const payloadNoLines = { ...samplePayload, lineItems: [] }
    await createAndSubmitInvoice({ businessProfileId: bizId, provider: 'VNPT', payload: payloadNoLines })
    const createArg = prismaMock.eInvoice.create.mock.calls[0]![0] as { data: { vatRate: number } }
    expect(createArg.data.vatRate).toBe(10)
  })

  it('uses vatRate from first line item', async () => {
    const payloadWith8Pct = {
      ...samplePayload,
      lineItems: [{ ...samplePayload.lineItems[0]!, vatRate: 8 }],
    }
    await createAndSubmitInvoice({ businessProfileId: bizId, provider: 'VNPT', payload: payloadWith8Pct })
    const createArg = prismaMock.eInvoice.create.mock.calls[0]![0] as { data: { vatRate: number } }
    expect(createArg.data.vatRate).toBe(8)
  })

  it('joins multiple line item descriptions', async () => {
    const multiLinePayload = {
      ...samplePayload,
      lineItems: [
        { ...samplePayload.lineItems[0]!, description: 'Item A' },
        { ...samplePayload.lineItems[0]!, lineNumber: 2, description: 'Item B' },
      ],
    }
    await createAndSubmitInvoice({ businessProfileId: bizId, provider: 'VNPT', payload: multiLinePayload })
    const createArg = prismaMock.eInvoice.create.mock.calls[0]![0] as { data: { description: string } }
    expect(createArg.data.description).toBe('Item A, Item B')
  })
})

// ===========================================================================
// createAndSubmitInvoice — provider.createInvoice failure
// ===========================================================================

describe('createAndSubmitInvoice — createInvoice failure', () => {
  it('logs failure, marks REJECTED, re-throws', async () => {
    const bizId = 'biz-create-fail-' + Date.now()
    registerProvider(bizId, makeMockProvider({
      createInvoice: vi.fn().mockRejectedValue(new Error('Provider down')),
    }))

    await expect(
      createAndSubmitInvoice({ businessProfileId: bizId, provider: 'VNPT', payload: samplePayload })
    ).rejects.toThrow('Invoice creation failed: Provider down')

    const auditArg = prismaMock.eInvoiceAuditLog.create.mock.calls[0]![0] as { data: { success: boolean; action: string } }
    expect(auditArg.data.success).toBe(false)
    expect(auditArg.data.action).toBe('CREATE')

    const updateArg = prismaMock.eInvoice.update.mock.calls[0]![0] as { data: { status: string } }
    expect(updateArg.data.status).toBe('REJECTED')
  })

  it('handles non-Error rejection (string)', async () => {
    const bizId = 'biz-create-fail-str-' + Date.now()
    registerProvider(bizId, makeMockProvider({
      createInvoice: vi.fn().mockRejectedValue('connection refused'),
    }))

    await expect(
      createAndSubmitInvoice({ businessProfileId: bizId, provider: 'VNPT', payload: samplePayload })
    ).rejects.toThrow('Invoice creation failed: connection refused')
  })
})

// ===========================================================================
// createAndSubmitInvoice — submitToGDT failure
// ===========================================================================

describe('createAndSubmitInvoice — submitToGDT failure', () => {
  it('logs SUBMIT failure, keeps DRAFT status, returns original invoice', async () => {
    const bizId = 'biz-gdt-fail-' + Date.now()
    registerProvider(bizId, makeMockProvider({
      submitToGDT: vi.fn().mockRejectedValue(new Error('GDT unreachable')),
    }))
    prismaMock.eInvoice.update.mockResolvedValueOnce({ ...mockEInvoice, providerInvoiceId: 'prov-001' })

    const result = await createAndSubmitInvoice({
      businessProfileId: bizId,
      provider: 'VNPT',
      payload: samplePayload,
    })

    expect(result.id).toBe(mockEInvoice.id)
    const auditCalls = prismaMock.eInvoiceAuditLog.create.mock.calls
    const submitAudit = auditCalls.find(
      (c) => (c[0] as { data: { action: string } }).data.action === 'SUBMIT'
    )
    expect((submitAudit![0] as { data: { success: boolean } }).data.success).toBe(false)
  })
})

// ===========================================================================
// lookupInvoiceStatus
// ===========================================================================

describe('lookupInvoiceStatus', () => {
  it('returns updated invoice and provider status', async () => {
    const bizId = 'biz-lookup-' + Date.now()
    registerProvider(bizId, makeMockProvider())
    prismaMock.eInvoice.findUniqueOrThrow.mockResolvedValue({
      ...mockEInvoice,
      providerInvoiceId: 'prov-001',
      businessProfileId: bizId,
    })
    prismaMock.eInvoice.update.mockResolvedValue({ ...mockEInvoice, status: 'ACCEPTED' })

    const { invoice, providerStatus } = await lookupInvoiceStatus('einv-001')

    expect(invoice.status).toBe('ACCEPTED')
    expect(providerStatus.status).toBe('ACCEPTED')
    expect(prismaMock.eInvoiceAuditLog.create).toHaveBeenCalledOnce()
  })

  it('throws when no providerInvoiceId', async () => {
    prismaMock.eInvoice.findUniqueOrThrow.mockResolvedValue({ ...mockEInvoice, providerInvoiceId: null })
    await expect(lookupInvoiceStatus('einv-001')).rejects.toThrow('has no provider ID')
  })

  it('maps PENDING → SUBMITTED', async () => {
    const bizId = 'biz-pending-' + Date.now()
    registerProvider(bizId, makeMockProvider({
      lookupStatus: vi.fn().mockResolvedValue({ status: 'PENDING', rawResponse: '{}' }),
    }))
    prismaMock.eInvoice.findUniqueOrThrow.mockResolvedValue({
      ...mockEInvoice,
      providerInvoiceId: 'prov-001',
      businessProfileId: bizId,
    })
    prismaMock.eInvoice.update.mockResolvedValue({ ...mockEInvoice, status: 'SUBMITTED' })

    await lookupInvoiceStatus('einv-001')
    const updateArg = prismaMock.eInvoice.update.mock.calls[0]![0] as { data: { status: string } }
    expect(updateArg.data.status).toBe('SUBMITTED')
  })

  it('preserves existing status for unmapped provider status', async () => {
    const bizId = 'biz-unknown-status-' + Date.now()
    registerProvider(bizId, makeMockProvider({
      lookupStatus: vi.fn().mockResolvedValue({ status: 'PROCESSING', rawResponse: '{}' }),
    }))
    const existingInvoice = {
      ...mockEInvoice,
      providerInvoiceId: 'prov-001',
      businessProfileId: bizId,
      status: 'SUBMITTED' as const,
    }
    prismaMock.eInvoice.findUniqueOrThrow.mockResolvedValue(existingInvoice)
    prismaMock.eInvoice.update.mockResolvedValue(existingInvoice)

    await lookupInvoiceStatus('einv-001')
    const updateArg = prismaMock.eInvoice.update.mock.calls[0]![0] as { data: { status: string } }
    expect(updateArg.data.status).toBe('SUBMITTED')
  })

  it('sets acceptedAt when provider status is ACCEPTED', async () => {
    const bizId = 'biz-accepted-' + Date.now()
    registerProvider(bizId, makeMockProvider())
    prismaMock.eInvoice.findUniqueOrThrow.mockResolvedValue({
      ...mockEInvoice,
      providerInvoiceId: 'prov-001',
      businessProfileId: bizId,
      acceptedAt: null,
    })
    prismaMock.eInvoice.update.mockResolvedValue({ ...mockEInvoice, status: 'ACCEPTED', acceptedAt: new Date() })

    await lookupInvoiceStatus('einv-001')
    const updateArg = prismaMock.eInvoice.update.mock.calls[0]![0] as { data: { acceptedAt: Date | null } }
    expect(updateArg.data.acceptedAt).toBeInstanceOf(Date)
  })

  it('maps CANCELLED provider status to CANCELLED', async () => {
    const bizId = 'biz-cancelled-lookup-' + Date.now()
    registerProvider(bizId, makeMockProvider({
      lookupStatus: vi.fn().mockResolvedValue({ status: 'CANCELLED', rawResponse: '{}' }),
    }))
    prismaMock.eInvoice.findUniqueOrThrow.mockResolvedValue({
      ...mockEInvoice,
      providerInvoiceId: 'prov-001',
      businessProfileId: bizId,
    })
    prismaMock.eInvoice.update.mockResolvedValue({ ...mockEInvoice, status: 'CANCELLED' })

    await lookupInvoiceStatus('einv-001')
    const updateArg = prismaMock.eInvoice.update.mock.calls[0]![0] as { data: { status: string } }
    expect(updateArg.data.status).toBe('CANCELLED')
  })

  it('maps REJECTED provider status to REJECTED', async () => {
    const bizId = 'biz-rejected-lookup-' + Date.now()
    registerProvider(bizId, makeMockProvider({
      lookupStatus: vi.fn().mockResolvedValue({ status: 'REJECTED', rawResponse: '{}' }),
    }))
    prismaMock.eInvoice.findUniqueOrThrow.mockResolvedValue({
      ...mockEInvoice,
      providerInvoiceId: 'prov-001',
      businessProfileId: bizId,
    })
    prismaMock.eInvoice.update.mockResolvedValue({ ...mockEInvoice, status: 'REJECTED' })

    await lookupInvoiceStatus('einv-001')
    const updateArg = prismaMock.eInvoice.update.mock.calls[0]![0] as { data: { status: string } }
    expect(updateArg.data.status).toBe('REJECTED')
  })
})

// ===========================================================================
// cancelInvoice
// ===========================================================================

describe('cancelInvoice', () => {
  it('cancels a SUBMITTED invoice successfully', async () => {
    const bizId = 'biz-cancel-ok-' + Date.now()
    registerProvider(bizId, makeMockProvider())
    prismaMock.eInvoice.findUniqueOrThrow.mockResolvedValue({
      ...mockEInvoice,
      providerInvoiceId: 'prov-001',
      status: 'SUBMITTED' as const,
      businessProfileId: bizId,
    })
    prismaMock.eInvoice.update.mockResolvedValue({ ...mockEInvoice, status: 'CANCELLED' })

    const result = await cancelInvoice('einv-001', 'Nhập sai thông tin')

    expect(result.status).toBe('CANCELLED')
    expect(prismaMock.eInvoiceAuditLog.create).toHaveBeenCalledOnce()
    const updateArg = prismaMock.eInvoice.update.mock.calls[0]![0] as { data: { cancellationReason: string; status: string } }
    expect(updateArg.data.cancellationReason).toBe('Nhập sai thông tin')
    expect(updateArg.data.status).toBe('CANCELLED')
  })

  it('cancels an ACCEPTED invoice successfully', async () => {
    const bizId = 'biz-cancel-accepted-' + Date.now()
    registerProvider(bizId, makeMockProvider())
    prismaMock.eInvoice.findUniqueOrThrow.mockResolvedValue({
      ...mockEInvoice,
      providerInvoiceId: 'prov-001',
      status: 'ACCEPTED' as const,
      businessProfileId: bizId,
    })
    prismaMock.eInvoice.update.mockResolvedValue({ ...mockEInvoice, status: 'CANCELLED' })

    const result = await cancelInvoice('einv-001', 'reason')
    expect(result.status).toBe('CANCELLED')
  })

  it('throws when no providerInvoiceId', async () => {
    prismaMock.eInvoice.findUniqueOrThrow.mockResolvedValue({ ...mockEInvoice, providerInvoiceId: null })
    await expect(cancelInvoice('einv-001', 'reason')).rejects.toThrow('has no provider ID')
  })

  it('throws when invoice is already CANCELLED', async () => {
    prismaMock.eInvoice.findUniqueOrThrow.mockResolvedValue({
      ...mockEInvoice,
      providerInvoiceId: 'prov-001',
      status: 'CANCELLED' as const,
    })
    await expect(cancelInvoice('einv-001', 'reason')).rejects.toThrow('already in status CANCELLED')
  })

  it('throws when invoice is in DRAFT status', async () => {
    prismaMock.eInvoice.findUniqueOrThrow.mockResolvedValue({
      ...mockEInvoice,
      providerInvoiceId: 'prov-001',
      status: 'DRAFT' as const,
    })
    await expect(cancelInvoice('einv-001', 'reason')).rejects.toThrow('already in status DRAFT')
  })

  it('throws when provider rejects cancellation', async () => {
    const bizId = 'biz-cancel-provider-fail-' + Date.now()
    registerProvider(bizId, makeMockProvider({
      cancelInvoice: vi.fn().mockResolvedValue({
        success: false,
        message: 'Already accepted by GDT',
        rawResponse: '{"error":true}',
      }),
    }))
    prismaMock.eInvoice.findUniqueOrThrow.mockResolvedValue({
      ...mockEInvoice,
      providerInvoiceId: 'prov-001',
      status: 'SUBMITTED' as const,
      businessProfileId: bizId,
    })

    await expect(cancelInvoice('einv-001', 'reason')).rejects.toThrow(
      'Cancellation rejected by provider: Already accepted by GDT'
    )
  })

  it('logs success=false in audit when provider rejects', async () => {
    const bizId = 'biz-cancel-audit-fail-' + Date.now()
    registerProvider(bizId, makeMockProvider({
      cancelInvoice: vi.fn().mockResolvedValue({
        success: false,
        message: 'Rejected',
        rawResponse: '{"error":true}',
      }),
    }))
    prismaMock.eInvoice.findUniqueOrThrow.mockResolvedValue({
      ...mockEInvoice,
      providerInvoiceId: 'prov-001',
      status: 'SUBMITTED' as const,
      businessProfileId: bizId,
    })

    try { await cancelInvoice('einv-001', 'reason') } catch { /* expected */ }

    const auditArg = prismaMock.eInvoiceAuditLog.create.mock.calls[0]![0] as {
      data: { success: boolean; action: string; errorMessage: string }
    }
    expect(auditArg.data.success).toBe(false)
    expect(auditArg.data.action).toBe('CANCEL')
    expect(auditArg.data.errorMessage).toBe('Rejected')
  })

  it('sets statusCode=400 in audit when cancellation fails', async () => {
    const bizId = 'biz-cancel-status-' + Date.now()
    registerProvider(bizId, makeMockProvider({
      cancelInvoice: vi.fn().mockResolvedValue({
        success: false,
        message: 'fail',
        rawResponse: '{}',
      }),
    }))
    prismaMock.eInvoice.findUniqueOrThrow.mockResolvedValue({
      ...mockEInvoice,
      providerInvoiceId: 'prov-001',
      status: 'SUBMITTED' as const,
      businessProfileId: bizId,
    })

    try { await cancelInvoice('einv-001', 'r') } catch { /* expected */ }

    const auditArg = prismaMock.eInvoiceAuditLog.create.mock.calls[0]![0] as { data: { statusCode: number } }
    expect(auditArg.data.statusCode).toBe(400)
  })
})

// ===========================================================================
// getInvoice
// ===========================================================================

describe('getInvoice', () => {
  it('returns invoice with audit logs ordered by createdAt asc', async () => {
    const invoiceWithLogs = { ...mockEInvoice, auditLogs: [{ id: 'log-1', action: 'CREATE' }] }
    prismaMock.eInvoice.findUniqueOrThrow.mockResolvedValue(invoiceWithLogs)

    const result = await getInvoice('einv-001')

    expect(result.id).toBe('einv-001')
    expect(prismaMock.eInvoice.findUniqueOrThrow).toHaveBeenCalledWith({
      where: { id: 'einv-001' },
      include: { auditLogs: { orderBy: { createdAt: 'asc' } } },
    })
  })
})

// ===========================================================================
// listInvoices
// ===========================================================================

describe('listInvoices', () => {
  it('returns invoices with total, page, pageSize defaults', async () => {
    const result = await listInvoices({ businessProfileId: 'biz-001' })

    expect(result.invoices).toHaveLength(1)
    expect(result.total).toBe(1)
    expect(result.page).toBe(1)
    expect(result.pageSize).toBe(20)
  })

  it('applies status filter', async () => {
    await listInvoices({ businessProfileId: 'biz-001', status: 'SUBMITTED' as const })

    const findArg = prismaMock.eInvoice.findMany.mock.calls[0]![0] as { where: Record<string, unknown> }
    expect(findArg.where.status).toBe('SUBMITTED')
  })

  it('omits status filter when not provided', async () => {
    await listInvoices({ businessProfileId: 'biz-001' })

    const findArg = prismaMock.eInvoice.findMany.mock.calls[0]![0] as { where: Record<string, unknown> }
    expect(findArg.where.status).toBeUndefined()
  })

  it('applies full date range filter', async () => {
    const from = new Date('2026-01-01')
    const to = new Date('2026-03-31')
    await listInvoices({ businessProfileId: 'biz-001', from, to })

    const findArg = prismaMock.eInvoice.findMany.mock.calls[0]![0] as {
      where: { invoiceDate?: { gte?: Date; lte?: Date } }
    }
    expect(findArg.where.invoiceDate?.gte).toEqual(from)
    expect(findArg.where.invoiceDate?.lte).toEqual(to)
  })

  it('applies only from filter', async () => {
    const from = new Date('2026-01-01')
    await listInvoices({ businessProfileId: 'biz-001', from })

    const findArg = prismaMock.eInvoice.findMany.mock.calls[0]![0] as {
      where: { invoiceDate?: { gte?: Date; lte?: Date } }
    }
    expect(findArg.where.invoiceDate?.gte).toEqual(from)
    expect(findArg.where.invoiceDate?.lte).toBeUndefined()
  })

  it('applies only to filter', async () => {
    const to = new Date('2026-03-31')
    await listInvoices({ businessProfileId: 'biz-001', to })

    const findArg = prismaMock.eInvoice.findMany.mock.calls[0]![0] as {
      where: { invoiceDate?: { gte?: Date; lte?: Date } }
    }
    expect(findArg.where.invoiceDate?.lte).toEqual(to)
    expect(findArg.where.invoiceDate?.gte).toBeUndefined()
  })

  it('omits invoiceDate filter when neither from nor to provided', async () => {
    await listInvoices({ businessProfileId: 'biz-001' })

    const findArg = prismaMock.eInvoice.findMany.mock.calls[0]![0] as { where: Record<string, unknown> }
    expect(findArg.where.invoiceDate).toBeUndefined()
  })

  it('computes skip from page and pageSize', async () => {
    await listInvoices({ businessProfileId: 'biz-001', page: 3, pageSize: 5 })

    const findArg = prismaMock.eInvoice.findMany.mock.calls[0]![0] as { skip: number; take: number }
    expect(findArg.skip).toBe(10) // (3-1) * 5
    expect(findArg.take).toBe(5)
  })

  it('orders results by invoiceDate desc', async () => {
    await listInvoices({ businessProfileId: 'biz-001' })

    const findArg = prismaMock.eInvoice.findMany.mock.calls[0]![0] as {
      orderBy: { invoiceDate: string }
    }
    expect(findArg.orderBy).toEqual({ invoiceDate: 'desc' })
  })
})
