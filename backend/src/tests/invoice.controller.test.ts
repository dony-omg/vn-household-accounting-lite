/**
 * Unit tests for invoice.controller.ts
 *
 * Tests the handler functions directly with mock req/res/next objects.
 * Prisma is mocked; invoice service functions are mocked.
 */

import { describe, it, expect, vi, beforeEach } from 'vitest'
import type { Request, Response, NextFunction } from 'express'
import {
  createInvoiceHandler,
  listInvoicesHandler,
  getInvoiceHandler,
  syncInvoiceStatusHandler,
  cancelInvoiceHandler,
} from '../controllers/invoice.controller'

// ---------------------------------------------------------------------------
// Mock invoice service
// ---------------------------------------------------------------------------
vi.mock('../services/invoice/invoice.service', () => ({
  createAndSubmitInvoice: vi.fn(),
  lookupInvoiceStatus: vi.fn(),
  cancelInvoice: vi.fn(),
  getInvoice: vi.fn(),
  listInvoices: vi.fn(),
  buildProvider: vi.fn(),
  registerProvider: vi.fn(),
}))

import {
  createAndSubmitInvoice,
  lookupInvoiceStatus,
  cancelInvoice,
  getInvoice,
  listInvoices,
  buildProvider,
  registerProvider,
} from '../services/invoice/invoice.service'

// ---------------------------------------------------------------------------
// Sample data
// ---------------------------------------------------------------------------

const mockInvoice = {
  id: 'inv-1',
  businessProfileId: 'biz-1',
  provider: 'VNPT',
  status: 'SUBMITTED',
  invoiceSeries: '1C25TBN',
  invoiceTemplate: '01GTKT0/001',
  invoiceDate: new Date('2026-03-17'),
  totalAmount: 1100000,
  createdAt: new Date(),
}

const validCreateBody = {
  provider: 'VNPT',
  providerConfig: { baseUrl: 'https://test.com', username: 'u', password: 'p' },
  invoiceTemplate: '01GTKT0/001',
  invoiceSeries: '1C25TBN',
  invoiceDate: '2026-03-17',
  seller: { taxCode: '0123456789', name: 'Cửa hàng ABC', address: '123 HCM' },
  buyer: { taxCode: '9876543210', name: 'Công ty XYZ', address: '456 HCM', email: 'xyz@example.com' },
  lineItems: [{ lineNumber: 1, description: 'Hàng hóa A', unit: 'cái', quantity: 10, unitPrice: 100000, lineTotal: 1000000, vatRate: 10, vatAmount: 100000 }],
  subtotal: 1000000,
  vatAmount: 100000,
  totalAmount: 1100000,
  paymentMethod: 'TM/CK',
}

// ---------------------------------------------------------------------------
// Helper to build mock req/res/next
// ---------------------------------------------------------------------------

function makeReq(overrides: Partial<Request> & { businessProfileId?: string } = {}): Request {
  return {
    businessProfileId: 'biz-1',
    body: {},
    params: {},
    query: {},
    ...overrides,
  } as unknown as Request
}

function makeRes() {
  const res = {
    status: vi.fn(),
    json: vi.fn(),
  }
  res.status.mockReturnValue(res)
  return res as unknown as Response
}

function makeNext(): NextFunction {
  return vi.fn() as unknown as NextFunction
}

beforeEach(() => {
  vi.clearAllMocks()
  ;(createAndSubmitInvoice as any).mockResolvedValue(mockInvoice)
  ;(lookupInvoiceStatus as any).mockResolvedValue({ invoice: mockInvoice, providerStatus: { status: 'ACCEPTED' } })
  ;(cancelInvoice as any).mockResolvedValue({ ...mockInvoice, status: 'CANCELLED' })
  ;(getInvoice as any).mockResolvedValue({ ...mockInvoice, auditLogs: [] })
  ;(listInvoices as any).mockResolvedValue({ invoices: [mockInvoice], total: 1, page: 1, pageSize: 20 })
  ;(buildProvider as any).mockReturnValue({ providerName: 'VNPT' })
  ;(registerProvider as any).mockImplementation(() => {})
})

// ===========================================================================
// createInvoiceHandler
// ===========================================================================

describe('createInvoiceHandler', () => {
  it('returns 400 for missing provider', async () => {
    const req = makeReq({ body: { ...validCreateBody, provider: undefined } })
    const res = makeRes()
    const next = makeNext()

    await createInvoiceHandler(req, res, next)

    expect(res.status).toHaveBeenCalledWith(400)
    expect(res.json).toHaveBeenCalledWith({ error: expect.stringContaining('provider') })
  })

  it('returns 400 for invalid provider type', async () => {
    const req = makeReq({ body: { ...validCreateBody, provider: 'INVALID' } })
    const res = makeRes()
    const next = makeNext()

    await createInvoiceHandler(req, res, next)

    expect(res.status).toHaveBeenCalledWith(400)
    expect(res.json).toHaveBeenCalledWith({ error: expect.stringContaining('VNPT') })
  })

  it('calls next(err) when not authenticated', async () => {
    const req = makeReq({ businessProfileId: undefined })
    const res = makeRes()
    const next = makeNext()

    await createInvoiceHandler(req, res, next)

    expect(next).toHaveBeenCalledWith(expect.any(Error))
  })

  it('creates invoice and returns 201 on success', async () => {
    const req = makeReq({ body: validCreateBody })
    const res = makeRes()
    const next = makeNext()

    await createInvoiceHandler(req, res, next)

    expect(createAndSubmitInvoice).toHaveBeenCalledWith(
      expect.objectContaining({ businessProfileId: 'biz-1', provider: 'VNPT' })
    )
    expect(res.status).toHaveBeenCalledWith(201)
    expect(res.json).toHaveBeenCalledWith(mockInvoice)
  })

  it('registers provider when providerConfig is supplied', async () => {
    const req = makeReq({ body: validCreateBody })
    const res = makeRes()
    const next = makeNext()

    await createInvoiceHandler(req, res, next)

    expect(buildProvider).toHaveBeenCalled()
    expect(registerProvider).toHaveBeenCalled()
  })

  it('skips provider registration when no providerConfig', async () => {
    const reqBody = { ...validCreateBody }
    delete reqBody.providerConfig
    const req = makeReq({ body: reqBody })
    const res = makeRes()
    const next = makeNext()

    await createInvoiceHandler(req, res, next)

    expect(registerProvider).not.toHaveBeenCalled()
  })

  it('calls next(err) when service throws', async () => {
    ;(createAndSubmitInvoice as any).mockRejectedValue(new Error('Service error'))
    const req = makeReq({ body: validCreateBody })
    const res = makeRes()
    const next = makeNext()

    await createInvoiceHandler(req, res, next)

    expect(next).toHaveBeenCalledWith(expect.objectContaining({ message: 'Service error' }))
  })

  it('accepts VIETTEL_S provider', async () => {
    const req = makeReq({ body: { ...validCreateBody, provider: 'VIETTEL_S' } })
    const res = makeRes()
    const next = makeNext()

    await createInvoiceHandler(req, res, next)

    expect(res.status).toHaveBeenCalledWith(201)
  })

  it('accepts MISA_AMIS provider', async () => {
    const req = makeReq({ body: { ...validCreateBody, provider: 'MISA_AMIS' } })
    const res = makeRes()
    const next = makeNext()

    await createInvoiceHandler(req, res, next)

    expect(res.status).toHaveBeenCalledWith(201)
  })
})

// ===========================================================================
// listInvoicesHandler
// ===========================================================================

describe('listInvoicesHandler', () => {
  it('returns invoices for authenticated business', async () => {
    const req = makeReq({ query: {} })
    const res = makeRes()
    const next = makeNext()

    await listInvoicesHandler(req, res, next)

    expect(listInvoices).toHaveBeenCalledWith(
      expect.objectContaining({ businessProfileId: 'biz-1' })
    )
    expect(res.json).toHaveBeenCalledWith({ invoices: [mockInvoice], total: 1, page: 1, pageSize: 20 })
  })

  it('passes query params to service', async () => {
    const req = makeReq({
      query: { status: 'SUBMITTED', from: '2026-01-01', to: '2026-03-31', page: '2', pageSize: '5' },
    })
    const res = makeRes()
    const next = makeNext()

    await listInvoicesHandler(req, res, next)

    expect(listInvoices).toHaveBeenCalledWith(
      expect.objectContaining({
        status: 'SUBMITTED',
        from: new Date('2026-01-01'),
        to: new Date('2026-03-31'),
        page: 2,
        pageSize: 5,
      })
    )
  })

  it('calls next(err) when not authenticated', async () => {
    const req = makeReq({ businessProfileId: undefined, query: {} })
    const res = makeRes()
    const next = makeNext()

    await listInvoicesHandler(req, res, next)

    expect(next).toHaveBeenCalledWith(expect.any(Error))
  })

  it('calls next(err) when service throws', async () => {
    ;(listInvoices as any).mockRejectedValue(new Error('DB error'))
    const req = makeReq({ query: {} })
    const res = makeRes()
    const next = makeNext()

    await listInvoicesHandler(req, res, next)

    expect(next).toHaveBeenCalledWith(expect.any(Error))
  })
})

// ===========================================================================
// getInvoiceHandler
// ===========================================================================

describe('getInvoiceHandler', () => {
  it('returns invoice by id', async () => {
    const req = makeReq({ params: { id: 'inv-1' } })
    const res = makeRes()
    const next = makeNext()

    await getInvoiceHandler(req, res, next)

    expect(getInvoice).toHaveBeenCalledWith('inv-1')
    expect(res.json).toHaveBeenCalledWith(expect.objectContaining({ id: 'inv-1' }))
  })

  it('calls next(err) when invoice not found', async () => {
    ;(getInvoice as any).mockRejectedValue(new Error('Not found'))
    const req = makeReq({ params: { id: 'nope' } })
    const res = makeRes()
    const next = makeNext()

    await getInvoiceHandler(req, res, next)

    expect(next).toHaveBeenCalledWith(expect.any(Error))
  })
})

// ===========================================================================
// syncInvoiceStatusHandler
// ===========================================================================

describe('syncInvoiceStatusHandler', () => {
  it('syncs status and returns result', async () => {
    const req = makeReq({ params: { id: 'inv-1' } })
    const res = makeRes()
    const next = makeNext()

    await syncInvoiceStatusHandler(req, res, next)

    expect(lookupInvoiceStatus).toHaveBeenCalledWith('inv-1')
    expect(res.json).toHaveBeenCalledWith({ invoice: mockInvoice, providerStatus: { status: 'ACCEPTED' } })
  })

  it('calls next(err) when service throws', async () => {
    ;(lookupInvoiceStatus as any).mockRejectedValue(new Error('Lookup failed'))
    const req = makeReq({ params: { id: 'inv-1' } })
    const res = makeRes()
    const next = makeNext()

    await syncInvoiceStatusHandler(req, res, next)

    expect(next).toHaveBeenCalledWith(expect.any(Error))
  })
})

// ===========================================================================
// cancelInvoiceHandler
// ===========================================================================

describe('cancelInvoiceHandler', () => {
  it('returns 400 when reason is missing', async () => {
    const req = makeReq({ params: { id: 'inv-1' }, body: {} })
    const res = makeRes()
    const next = makeNext()

    await cancelInvoiceHandler(req, res, next)

    expect(res.status).toHaveBeenCalledWith(400)
    expect(res.json).toHaveBeenCalledWith({ error: 'reason is required for cancellation' })
    expect(cancelInvoice).not.toHaveBeenCalled()
  })

  it('returns 400 when reason is empty string', async () => {
    const req = makeReq({ params: { id: 'inv-1' }, body: { reason: '' } })
    const res = makeRes()
    const next = makeNext()

    await cancelInvoiceHandler(req, res, next)

    expect(res.status).toHaveBeenCalledWith(400)
  })

  it('cancels invoice with valid reason', async () => {
    const req = makeReq({ params: { id: 'inv-1' }, body: { reason: 'Duplicate' } })
    const res = makeRes()
    const next = makeNext()

    await cancelInvoiceHandler(req, res, next)

    expect(cancelInvoice).toHaveBeenCalledWith('inv-1', 'Duplicate')
    expect(res.json).toHaveBeenCalledWith(expect.objectContaining({ status: 'CANCELLED' }))
  })

  it('calls next(err) when service throws', async () => {
    ;(cancelInvoice as any).mockRejectedValue(new Error('Already cancelled'))
    const req = makeReq({ params: { id: 'inv-1' }, body: { reason: 'Test' } })
    const res = makeRes()
    const next = makeNext()

    await cancelInvoiceHandler(req, res, next)

    expect(next).toHaveBeenCalledWith(expect.any(Error))
  })
})
