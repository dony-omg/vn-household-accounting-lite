/**
 * Invoice Controller
 *
 * Handles HTTP requests for e-invoice endpoints.
 * All routes require authentication (businessProfileId comes from JWT).
 *
 * POST   /invoices              — create + submit invoice
 * GET    /invoices              — list invoices for business
 * GET    /invoices/:id          — get invoice with audit log
 * POST   /invoices/:id/status   — sync status from provider
 * DELETE /invoices/:id          — cancel invoice
 */

import { Request, Response, NextFunction } from 'express'
import {
  createAndSubmitInvoice,
  createInvoiceFromTransaction,
  lookupInvoiceStatus,
  cancelInvoice,
  getInvoice,
  listInvoices,
  buildProvider,
  registerProvider,
} from '../services/invoice/invoice.service'
import { CreateInvoicePayload } from '../services/invoice/invoiceProvider.interface'
import { EInvoiceProvider, EInvoiceStatus } from '@prisma/client'

/** Retrieve businessProfileId from the auth middleware */
function getBusinessId(req: Request): string {
  const id = (req as Request & { businessProfileId?: string }).businessProfileId
  if (!id) throw new Error('Not authenticated')
  return id
}

/**
 * Ensure the provider adapter is registered for this business.
 * In production, provider config is loaded from a secure config store.
 * Here we accept provider config in the request body for flexibility.
 */
function ensureProvider(
  businessProfileId: string,
  providerType: EInvoiceProvider,
  providerConfig?: {
    baseUrl: string
    username: string
    password: string
  }
): void {
  if (!providerConfig) return // Already registered from previous call
  const config = {
    baseUrl: providerConfig.baseUrl,
    username: providerConfig.username,
    password: providerConfig.password,
    taxCode: businessProfileId, // Overridden by actual tax code in real usage
  }
  registerProvider(businessProfileId, buildProvider(providerType, config))
}

export async function createInvoiceHandler(
  req: Request,
  res: Response,
  next: NextFunction
): Promise<void> {
  try {
    const businessProfileId = getBusinessId(req)
    const {
      provider,
      providerConfig,
      taxPeriodId,
      invoiceTemplate,
      invoiceSeries,
      invoiceDate,
      seller,
      buyer,
      lineItems,
      subtotal,
      vatAmount,
      totalAmount,
      paymentMethod,
      notes,
    } = req.body as {
      provider: EInvoiceProvider
      providerConfig?: { baseUrl: string; username: string; password: string }
      taxPeriodId?: string
      invoiceTemplate: string
      invoiceSeries: string
      invoiceDate: string
      seller: CreateInvoicePayload['seller']
      buyer: CreateInvoicePayload['buyer']
      lineItems: CreateInvoicePayload['lineItems']
      subtotal: number
      vatAmount: number
      totalAmount: number
      paymentMethod?: string
      notes?: string
    }

    if (!provider || !['VNPT', 'VIETTEL_S', 'MISA_AMIS'].includes(provider)) {
      res.status(400).json({ error: 'provider must be one of VNPT, VIETTEL_S, MISA_AMIS' })
      return
    }

    ensureProvider(businessProfileId, provider, providerConfig)

    const payload: CreateInvoicePayload = {
      invoiceTemplate,
      invoiceSeries,
      invoiceDate: new Date(invoiceDate),
      seller,
      buyer,
      lineItems,
      subtotal,
      vatAmount,
      totalAmount,
      paymentMethod,
      notes,
    }

    const invoice = await createAndSubmitInvoice({
      businessProfileId,
      taxPeriodId,
      provider,
      payload,
    })

    res.status(201).json(invoice)
  } catch (err) {
    next(err)
  }
}

export async function listInvoicesHandler(
  req: Request,
  res: Response,
  next: NextFunction
): Promise<void> {
  try {
    const businessProfileId = getBusinessId(req)
    const { status, from, to, page, pageSize } = req.query

    const result = await listInvoices({
      businessProfileId,
      status: status as EInvoiceStatus | undefined,
      from: from ? new Date(from as string) : undefined,
      to: to ? new Date(to as string) : undefined,
      page: page ? parseInt(page as string) : undefined,
      pageSize: pageSize ? parseInt(pageSize as string) : undefined,
    })

    res.json(result)
  } catch (err) {
    next(err)
  }
}

export async function getInvoiceHandler(
  req: Request,
  res: Response,
  next: NextFunction
): Promise<void> {
  try {
    const invoice = await getInvoice(req.params.id)
    res.json(invoice)
  } catch (err) {
    next(err)
  }
}

export async function syncInvoiceStatusHandler(
  req: Request,
  res: Response,
  next: NextFunction
): Promise<void> {
  try {
    const result = await lookupInvoiceStatus(req.params.id)
    res.json(result)
  } catch (err) {
    next(err)
  }
}

export async function cancelInvoiceHandler(
  req: Request,
  res: Response,
  next: NextFunction
): Promise<void> {
  try {
    const { reason } = req.body as { reason?: string }
    if (!reason) {
      res.status(400).json({ error: 'reason is required for cancellation' })
      return
    }
    const invoice = await cancelInvoice(req.params.id, reason)
    res.json(invoice)
  } catch (err) {
    next(err)
  }
}

/**
 * POST /invoices/from-transaction/:transactionId
 *
 * Create and submit an e-invoice mapped from an existing REVENUE transaction.
 * The seller info is sourced from the business profile; buyer from the linked
 * customer (if any). Line items are derived from the transaction.
 *
 * Body:
 *   provider          — EInvoiceProvider enum value
 *   providerConfig?   — { baseUrl, username, password } (if not pre-registered)
 *   invoiceSeries?    — override default "1C25TBN"
 *   invoiceTemplate?  — override default "01GTKT0/001"
 */
export async function createInvoiceFromTransactionHandler(
  req: Request,
  res: Response,
  next: NextFunction
): Promise<void> {
  try {
    const businessProfileId = getBusinessId(req)
    const { transactionId } = req.params
    const { provider, providerConfig, invoiceSeries, invoiceTemplate } = req.body as {
      provider: EInvoiceProvider
      providerConfig?: { baseUrl: string; username: string; password: string }
      invoiceSeries?: string
      invoiceTemplate?: string
    }

    if (!provider || !['VNPT', 'VIETTEL_S', 'MISA_AMIS'].includes(provider)) {
      res.status(400).json({ error: 'provider must be one of VNPT, VIETTEL_S, MISA_AMIS' })
      return
    }

    ensureProvider(businessProfileId, provider, providerConfig)

    const invoice = await createInvoiceFromTransaction({
      transactionId,
      provider,
      invoiceSeries,
      invoiceTemplate,
    })

    res.status(201).json(invoice)
  } catch (err) {
    next(err)
  }
}
