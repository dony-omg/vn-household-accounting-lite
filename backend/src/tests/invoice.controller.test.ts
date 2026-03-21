/**
 * invoice.controller.test.ts
 *
 * Unit tests for invoice controller handlers.
 * The invoice service is mocked so tests exercise only the HTTP
 * request/response handling layer.
 */

import { describe, it, expect, vi, beforeEach } from 'vitest'
import type { Request, Response, NextFunction } from 'express'

// ---------------------------------------------------------------------------
// Mock the invoice service before importing controller
// ---------------------------------------------------------------------------
const { serviceMock } = vi.hoisted(() => {
  const serviceMock = {
    createAndSubmitInvoice: vi.fn(),
    listInvoices: vi.fn(),
    getInvoice: vi.fn(),
    lookupInvoiceStatus: vi.fn(),
    cancelInvoice: vi.fn(),
    buildProvider: vi.fn(),
    registerProvider: vi.fn(),
  }
  return { serviceMock }
})

vi.mock('../services/invoice/invoice.service', () => serviceMock)
vi.mock('@prisma/client', () => ({
  PrismaClient: vi.fn().mockImplementation(() => ({})),
  EInvoiceProvider: {},
  EInvoiceStatus: {},
}))

import {
  createInvoiceHandler,
  listInvoicesHandler,
  getInvoiceHandler,
  syncInvoiceStatusHandler,
  cancelInvoiceHandler,
} from '../controllers/invoice.controller'

// ---------------------------------------------------------------------------
// Mock request/response factory
// ---------------------------------------------------------------------------

interface MockRequest extends Partial<Request> {
  businessProfileId?: string
}

function makeReq(overrides: MockRequest = {}): Request {
  return {
    params: {},
    query: {},
    body: {},
    ...overrides,
  } as unknown as Request
}

function makeRes() {
  const res = {
    statusCode: 200,
    body: undefined as unknown,
    status: vi.fn().mockReturnThis() as unknown as Response['status'],
    json: vi.fn().mockImplementation(function (this: ReturnType<typeof makeRes>, data: unknown) {
      this.body = data
      return this
    }),
  }
  // capture status calls
  const originalStatus = res.status
  res.status = vi.fn().mockImplementation((code: number) => {
    res.statusCode = code
    return res
  }) as unknown as Response['status']
  void originalStatus
  return res
}

function makeNext(): NextFunction {
  return vi.fn() as NextFunction
}

const mockInvoice = {
  id: 'inv-001',
  businessProfileId: 'biz-001',
  provider: 'VNPT',
  status: 'SUBMITTED',
  invoiceSeries: '1C25TBN',
  invoiceTemplate: '01GTKT0/001',
  invoiceDate: new Date('2026-03-17'),
  subtotal: 1000000,
  vatAmount: 100000,
  totalAmount: 1100000,
}

const validBody = {
  provider: 'VNPT',
  providerConfig: { baseUrl: 'https://hddt.vnpt.vn', username: 'u', password: 'p' },
  invoiceTemplate: '01GTKT0/001',
  invoiceSeries: '1C25TBN',
  invoiceDate: '2026-03-17',
  seller: { taxCode: '0123456789', name: 'Cửa hàng ABC', address: 'abc', phone: '090', email: 'a@b.com' },
  buyer: { taxCode: '9876543210', name: 'Cty XYZ', address: 'xyz', email: 'x@y.com' },
  lineItems: [{ lineNumber: 1, description: 'Item', unit: 'cái', quantity: 1, unitPrice: 100000, lineTotal: 100000, vatRate: 10, vatAmount: 10000 }],
  subtotal: 100000,
  vatAmount: 10000,
  totalAmount: 110000,
  paymentMethod: 'TM/CK',
}

beforeEach(() => {
  vi.clearAllMocks()
  serviceMock.createAndSubmitInvoice.mockResolvedValue(mockInvoice)
  serviceMock.listInvoices.mockResolvedValue({ invoices: [mockInvoice], total: 1, page: 1, pageSize: 20 })
  serviceMock.getInvoice.mockResolvedValue({ ...mockInvoice, auditLogs: [] })
  serviceMock.lookupInvoiceStatus.mockResolvedValue({ invoice: mockInvoice, providerStatus: { status: 'ACCEPTED' } })
  serviceMock.cancelInvoice.mockResolvedValue({ ...mockInvoice, status: 'CANCELLED' })
  serviceMock.buildProvider.mockReturnValue({ providerName: 'VNPT' })
  serviceMock.registerProvider.mockReturnValue(undefined)
})

// ===========================================================================
// createInvoiceHandler
// ===========================================================================

describe('createInvoiceHandler', () => {
  it('calls next(err) when businessProfileId is missing', async () => {
    const req = makeReq({ body: validBody })
    const res = makeRes()
    const next = makeNext()

    await createInvoiceHandler(req, res as unknown as Response, next)

    expect(next).toHaveBeenCalledWith(expect.any(Error))
    const err = (next as ReturnType<typeof vi.fn>).mock.calls[0]![0] as Error
    expect(err.message).toBe('Not authenticated')
  })

  it('returns 400 when provider is missing', async () => {
    const req = makeReq({ businessProfileId: 'biz-001', body: { ...validBody, provider: undefined } })
    const res = makeRes()
    const next = makeNext()

    await createInvoiceHandler(req, res as unknown as Response, next)

    expect(res.statusCode).toBe(400)
    expect((res.body as { error: string }).error).toContain('provider must be one of')
  })

  it('returns 400 when provider is invalid', async () => {
    const req = makeReq({ businessProfileId: 'biz-001', body: { ...validBody, provider: 'BAD_PROVIDER' } })
    const res = makeRes()
    const next = makeNext()

    await createInvoiceHandler(req, res as unknown as Response, next)

    expect(res.statusCode).toBe(400)
    expect((res.body as { error: string }).error).toContain('provider must be one of')
  })

  it('returns 400 for empty provider string', async () => {
    const req = makeReq({ businessProfileId: 'biz-001', body: { ...validBody, provider: '' } })
    const res = makeRes()
    const next = makeNext()

    await createInvoiceHandler(req, res as unknown as Response, next)

    expect(res.statusCode).toBe(400)
  })

  it('creates invoice and returns 201 on success', async () => {
    const req = makeReq({ businessProfileId: 'biz-001', body: validBody })
    const res = makeRes()
    const next = makeNext()

    await createInvoiceHandler(req, res as unknown as Response, next)

    expect(serviceMock.createAndSubmitInvoice).toHaveBeenCalledOnce()
    expect(res.statusCode).toBe(201)
    expect(res.body).toEqual(mockInvoice)
  })

  it('registers provider when providerConfig is supplied', async () => {
    const req = makeReq({ businessProfileId: 'biz-001', body: validBody })
    const res = makeRes()
    await createInvoiceHandler(req, res as unknown as Response, makeNext())

    expect(serviceMock.buildProvider).toHaveBeenCalledWith('VNPT', expect.objectContaining({ baseUrl: 'https://hddt.vnpt.vn' }))
    expect(serviceMock.registerProvider).toHaveBeenCalledWith('biz-001', { providerName: 'VNPT' })
  })

  it('skips provider registration when providerConfig is absent', async () => {
    const req = makeReq({ businessProfileId: 'biz-001', body: { ...validBody, providerConfig: undefined } })
    const res = makeRes()
    await createInvoiceHandler(req, res as unknown as Response, makeNext())

    expect(serviceMock.buildProvider).not.toHaveBeenCalled()
    expect(serviceMock.registerProvider).not.toHaveBeenCalled()
  })

  it('passes VIETTEL_S provider through validation', async () => {
    const req = makeReq({ businessProfileId: 'biz-001', body: { ...validBody, provider: 'VIETTEL_S' } })
    const res = makeRes()
    await createInvoiceHandler(req, res as unknown as Response, makeNext())

    expect(serviceMock.createAndSubmitInvoice).toHaveBeenCalledWith(
      expect.objectContaining({ provider: 'VIETTEL_S' })
    )
  })

  it('passes MISA_AMIS provider through validation', async () => {
    const req = makeReq({ businessProfileId: 'biz-001', body: { ...validBody, provider: 'MISA_AMIS' } })
    const res = makeRes()
    await createInvoiceHandler(req, res as unknown as Response, makeNext())

    expect(serviceMock.createAndSubmitInvoice).toHaveBeenCalledWith(
      expect.objectContaining({ provider: 'MISA_AMIS' })
    )
  })

  it('converts invoiceDate string to Date object', async () => {
    const req = makeReq({ businessProfileId: 'biz-001', body: { ...validBody, invoiceDate: '2026-01-15' } })
    const res = makeRes()
    await createInvoiceHandler(req, res as unknown as Response, makeNext())

    const call = serviceMock.createAndSubmitInvoice.mock.calls[0]![0] as { payload: { invoiceDate: Date } }
    expect(call.payload.invoiceDate).toBeInstanceOf(Date)
  })

  it('calls next(err) on service error', async () => {
    serviceMock.createAndSubmitInvoice.mockRejectedValue(new Error('Provider error'))
    const req = makeReq({ businessProfileId: 'biz-001', body: validBody })
    const res = makeRes()
    const next = makeNext()

    await createInvoiceHandler(req, res as unknown as Response, next)

    expect(next).toHaveBeenCalledWith(expect.objectContaining({ message: 'Provider error' }))
  })

  it('passes taxPeriodId when provided', async () => {
    const req = makeReq({ businessProfileId: 'biz-001', body: { ...validBody, taxPeriodId: 'tp-001' } })
    const res = makeRes()
    await createInvoiceHandler(req, res as unknown as Response, makeNext())

    const call = serviceMock.createAndSubmitInvoice.mock.calls[0]![0] as { taxPeriodId: string }
    expect(call.taxPeriodId).toBe('tp-001')
  })
})

// ===========================================================================
// listInvoicesHandler
// ===========================================================================

describe('listInvoicesHandler', () => {
  it('calls next(err) when not authenticated', async () => {
    const req = makeReq({ query: {} })
    const res = makeRes()
    const next = makeNext()

    await listInvoicesHandler(req, res as unknown as Response, next)

    expect(next).toHaveBeenCalledWith(expect.objectContaining({ message: 'Not authenticated' }))
  })

  it('returns invoice list on success', async () => {
    const req = makeReq({ businessProfileId: 'biz-001', query: {} })
    const res = makeRes()
    await listInvoicesHandler(req, res as unknown as Response, makeNext())

    expect(serviceMock.listInvoices).toHaveBeenCalledOnce()
    expect(res.body).toEqual({ invoices: [mockInvoice], total: 1, page: 1, pageSize: 20 })
  })

  it('passes status filter from query', async () => {
    const req = makeReq({ businessProfileId: 'biz-001', query: { status: 'SUBMITTED' } })
    const res = makeRes()
    await listInvoicesHandler(req, res as unknown as Response, makeNext())

    const call = serviceMock.listInvoices.mock.calls[0]![0] as { status: string }
    expect(call.status).toBe('SUBMITTED')
  })

  it('parses from/to date query parameters', async () => {
    const req = makeReq({
      businessProfileId: 'biz-001',
      query: { from: '2026-01-01', to: '2026-03-31' },
    })
    const res = makeRes()
    await listInvoicesHandler(req, res as unknown as Response, makeNext())

    const call = serviceMock.listInvoices.mock.calls[0]![0] as { from: Date; to: Date }
    expect(call.from).toBeInstanceOf(Date)
    expect(call.to).toBeInstanceOf(Date)
  })

  it('parses page and pageSize from query', async () => {
    const req = makeReq({ businessProfileId: 'biz-001', query: { page: '3', pageSize: '5' } })
    const res = makeRes()
    await listInvoicesHandler(req, res as unknown as Response, makeNext())

    const call = serviceMock.listInvoices.mock.calls[0]![0] as { page: number; pageSize: number }
    expect(call.page).toBe(3)
    expect(call.pageSize).toBe(5)
  })

  it('passes undefined for missing optional query params', async () => {
    const req = makeReq({ businessProfileId: 'biz-001', query: {} })
    const res = makeRes()
    await listInvoicesHandler(req, res as unknown as Response, makeNext())

    const call = serviceMock.listInvoices.mock.calls[0]![0] as { from: unknown; to: unknown; status: unknown }
    expect(call.from).toBeUndefined()
    expect(call.to).toBeUndefined()
    expect(call.status).toBeUndefined()
  })

  it('calls next(err) on service error', async () => {
    serviceMock.listInvoices.mockRejectedValue(new Error('DB error'))
    const req = makeReq({ businessProfileId: 'biz-001', query: {} })
    const res = makeRes()
    const next = makeNext()

    await listInvoicesHandler(req, res as unknown as Response, next)

    expect(next).toHaveBeenCalledWith(expect.objectContaining({ message: 'DB error' }))
  })
})

// ===========================================================================
// getInvoiceHandler
// ===========================================================================

describe('getInvoiceHandler', () => {
  it('returns invoice with audit logs on success', async () => {
    const req = makeReq({ params: { id: 'inv-001' } })
    const res = makeRes()
    await getInvoiceHandler(req, res as unknown as Response, makeNext())

    expect(serviceMock.getInvoice).toHaveBeenCalledWith('inv-001')
    expect((res.body as { id: string }).id).toBe('inv-001')
  })

  it('calls next(err) when invoice not found', async () => {
    serviceMock.getInvoice.mockRejectedValue(new Error('Not found'))
    const req = makeReq({ params: { id: 'inv-999' } })
    const res = makeRes()
    const next = makeNext()

    await getInvoiceHandler(req, res as unknown as Response, next)

    expect(next).toHaveBeenCalledWith(expect.objectContaining({ message: 'Not found' }))
  })
})

// ===========================================================================
// syncInvoiceStatusHandler
// ===========================================================================

describe('syncInvoiceStatusHandler', () => {
  it('returns lookup result on success', async () => {
    const req = makeReq({ params: { id: 'inv-001' } })
    const res = makeRes()
    await syncInvoiceStatusHandler(req, res as unknown as Response, makeNext())

    expect(serviceMock.lookupInvoiceStatus).toHaveBeenCalledWith('inv-001')
    expect(res.body).toEqual({ invoice: mockInvoice, providerStatus: { status: 'ACCEPTED' } })
  })

  it('calls next(err) on service error', async () => {
    serviceMock.lookupInvoiceStatus.mockRejectedValue(new Error('Provider timeout'))
    const req = makeReq({ params: { id: 'inv-001' } })
    const res = makeRes()
    const next = makeNext()

    await syncInvoiceStatusHandler(req, res as unknown as Response, next)

    expect(next).toHaveBeenCalledWith(expect.objectContaining({ message: 'Provider timeout' }))
  })
})

// ===========================================================================
// cancelInvoiceHandler
// ===========================================================================

describe('cancelInvoiceHandler', () => {
  it('returns 400 when reason is missing', async () => {
    const req = makeReq({ params: { id: 'inv-001' }, body: {} })
    const res = makeRes()
    const next = makeNext()

    await cancelInvoiceHandler(req, res as unknown as Response, next)

    expect(res.statusCode).toBe(400)
    expect((res.body as { error: string }).error).toBe('reason is required for cancellation')
    expect(next).not.toHaveBeenCalled()
  })

  it('returns 400 when reason is empty string', async () => {
    const req = makeReq({ params: { id: 'inv-001' }, body: { reason: '' } })
    const res = makeRes()
    const next = makeNext()

    await cancelInvoiceHandler(req, res as unknown as Response, next)

    expect(res.statusCode).toBe(400)
    expect((res.body as { error: string }).error).toBe('reason is required for cancellation')
  })

  it('cancels invoice and returns result on success', async () => {
    const req = makeReq({ params: { id: 'inv-001' }, body: { reason: 'Nhập sai' } })
    const res = makeRes()
    await cancelInvoiceHandler(req, res as unknown as Response, makeNext())

    expect(serviceMock.cancelInvoice).toHaveBeenCalledWith('inv-001', 'Nhập sai')
    expect((res.body as { status: string }).status).toBe('CANCELLED')
  })

  it('calls next(err) on service error', async () => {
    serviceMock.cancelInvoice.mockRejectedValue(new Error('Already cancelled'))
    const req = makeReq({ params: { id: 'inv-001' }, body: { reason: 'reason' } })
    const res = makeRes()
    const next = makeNext()

    await cancelInvoiceHandler(req, res as unknown as Response, next)

    expect(next).toHaveBeenCalledWith(expect.objectContaining({ message: 'Already cancelled' }))
  })
})
