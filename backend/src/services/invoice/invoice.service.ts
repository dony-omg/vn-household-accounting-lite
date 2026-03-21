/**
 * Invoice Service — Orchestration Layer
 *
 * Coordinates:
 * - Provider selection and initialization
 * - Invoice lifecycle (create, submit, cancel, lookup)
 * - Persistence via Prisma (EInvoice + EInvoiceAuditLog)
 * - Audit trail for all GDT API calls
 * - Transaction-to-invoice mapping (createInvoiceFromTransaction)
 */

import { PrismaClient, EInvoiceProvider, EInvoiceStatus } from '@prisma/client'
import { InvoiceProvider, CreateInvoicePayload, ProviderConfig } from './invoiceProvider.interface'
import { VnptAdapter } from './providers/vnpt.adapter'
import { ViettelSAdapter } from './providers/viettelS.adapter'
import { MisaAmisAdapter } from './providers/misaAmis.adapter'

const prisma = new PrismaClient()

// ---------------------------------------------------------------------------
// Provider registry — swap providers by config, no core code changes needed
// ---------------------------------------------------------------------------

const providerInstances = new Map<string, InvoiceProvider>()

export function registerProvider(businessProfileId: string, provider: InvoiceProvider): void {
  providerInstances.set(businessProfileId, provider)
}

export function getProvider(businessProfileId: string): InvoiceProvider {
  const provider = providerInstances.get(businessProfileId)
  if (!provider) {
    throw new Error(
      `No e-invoice provider configured for business ${businessProfileId}. ` +
      'Call registerProvider() with a valid adapter before creating invoices.'
    )
  }
  return provider
}

/** Factory: build the correct adapter from stored config */
export function buildProvider(providerType: EInvoiceProvider, config: ProviderConfig): InvoiceProvider {
  switch (providerType) {
    case 'VNPT':
      return new VnptAdapter(config)
    case 'VIETTEL_S':
      return new ViettelSAdapter(config)
    case 'MISA_AMIS':
      return new MisaAmisAdapter(config)
    default: {
      const _exhaustive: never = providerType
      throw new Error(`Unknown provider type: ${_exhaustive}`)
    }
  }
}

// ---------------------------------------------------------------------------
// Audit log helper — always append, never update
// ---------------------------------------------------------------------------

async function appendAuditLog(params: {
  eInvoiceId: string
  action: string
  provider: EInvoiceProvider
  requestBody?: string
  responseBody?: string
  statusCode?: number
  success: boolean
  errorMessage?: string
}): Promise<void> {
  await prisma.eInvoiceAuditLog.create({ data: params })
}

// ---------------------------------------------------------------------------
// Service methods
// ---------------------------------------------------------------------------

export interface CreateEInvoiceInput {
  businessProfileId: string
  taxPeriodId?: string
  provider: EInvoiceProvider
  payload: CreateInvoicePayload
}

/**
 * Create and submit an e-invoice end-to-end:
 * 1. Persist as DRAFT
 * 2. Call provider.createInvoice (generates + signs XML)
 * 3. Call provider.submitToGDT
 * 4. Update status to SUBMITTED
 * 5. Log all API calls to audit trail
 */
export async function createAndSubmitInvoice(input: CreateEInvoiceInput) {
  const { businessProfileId, taxPeriodId, provider: providerType, payload } = input

  // Persist draft record
  const eInvoice = await prisma.eInvoice.create({
    data: {
      businessProfileId,
      taxPeriodId,
      provider: providerType,
      status: 'DRAFT',
      invoiceSeries: payload.invoiceSeries,
      invoiceTemplate: payload.invoiceTemplate,
      invoiceDate: payload.invoiceDate,
      sellerTaxCode: payload.seller.taxCode,
      sellerName: payload.seller.name,
      sellerAddress: payload.seller.address,
      buyerTaxCode: payload.buyer.taxCode,
      buyerName: payload.buyer.name,
      buyerAddress: payload.buyer.address,
      buyerEmail: payload.buyer.email,
      subtotal: payload.subtotal,
      vatRate: payload.lineItems[0]?.vatRate ?? 10,
      vatAmount: payload.vatAmount,
      totalAmount: payload.totalAmount,
      description: payload.lineItems.map((li) => li.description).join(', '),
    },
  })

  const provider = getProvider(businessProfileId)
  let submitResult

  // Step: Create invoice at provider
  try {
    submitResult = await provider.createInvoice(payload)
    await appendAuditLog({
      eInvoiceId: eInvoice.id,
      action: 'CREATE',
      provider: providerType,
      requestBody: JSON.stringify(payload),
      responseBody: submitResult.rawResponse,
      statusCode: 200,
      success: true,
    })
  } catch (err) {
    const errorMessage = err instanceof Error ? err.message : String(err)
    await appendAuditLog({
      eInvoiceId: eInvoice.id,
      action: 'CREATE',
      provider: providerType,
      requestBody: JSON.stringify(payload),
      success: false,
      errorMessage,
    })
    await prisma.eInvoice.update({
      where: { id: eInvoice.id },
      data: { status: 'REJECTED' },
    })
    throw new Error(`Invoice creation failed: ${errorMessage}`)
  }

  // Update with provider ID and signed XML
  await prisma.eInvoice.update({
    where: { id: eInvoice.id },
    data: {
      providerInvoiceId: submitResult.providerInvoiceId,
      invoiceNumber: submitResult.invoiceNumber,
      xmlContent: submitResult.signedXml,
      signedAt: new Date(),
    },
  })

  // Step: Submit to GDT
  try {
    const gdtResult = await provider.submitToGDT(submitResult.providerInvoiceId)
    await appendAuditLog({
      eInvoiceId: eInvoice.id,
      action: 'SUBMIT',
      provider: providerType,
      requestBody: JSON.stringify({ providerInvoiceId: submitResult.providerInvoiceId }),
      responseBody: gdtResult.rawResponse,
      statusCode: 200,
      success: true,
    })

    const updated = await prisma.eInvoice.update({
      where: { id: eInvoice.id },
      data: {
        status: 'SUBMITTED',
        gdtTransactionId: gdtResult.gdtTransactionId,
        submittedAt: new Date(),
      },
    })

    return updated
  } catch (err) {
    const errorMessage = err instanceof Error ? err.message : String(err)
    await appendAuditLog({
      eInvoiceId: eInvoice.id,
      action: 'SUBMIT',
      provider: providerType,
      success: false,
      errorMessage,
    })
    // Keep as DRAFT (not REJECTED) — can be retried
    return eInvoice
  }
}

/**
 * Look up the current GDT status of an invoice and sync to DB.
 */
export async function lookupInvoiceStatus(invoiceId: string) {
  const eInvoice = await prisma.eInvoice.findUniqueOrThrow({ where: { id: invoiceId } })
  if (!eInvoice.providerInvoiceId) {
    throw new Error('Invoice has no provider ID — has it been submitted?')
  }

  const provider = getProvider(eInvoice.businessProfileId)
  const result = await provider.lookupStatus(eInvoice.providerInvoiceId)

  await appendAuditLog({
    eInvoiceId: invoiceId,
    action: 'LOOKUP',
    provider: eInvoice.provider,
    responseBody: result.rawResponse,
    statusCode: 200,
    success: true,
  })

  // Sync status to DB
  const statusMap: Record<string, EInvoiceStatus> = {
    ACCEPTED: 'ACCEPTED',
    REJECTED: 'REJECTED',
    PENDING: 'SUBMITTED',
    CANCELLED: 'CANCELLED',
  }

  const updated = await prisma.eInvoice.update({
    where: { id: invoiceId },
    data: {
      status: statusMap[result.status] ?? eInvoice.status,
      invoiceNumber: result.invoiceNumber ?? eInvoice.invoiceNumber,
      gdtTransactionId: result.gdtTransactionId ?? eInvoice.gdtTransactionId,
      acceptedAt: result.status === 'ACCEPTED' ? new Date() : eInvoice.acceptedAt,
    },
  })

  return { invoice: updated, providerStatus: result }
}

/**
 * Cancel an e-invoice at the provider and mark as CANCELLED in DB.
 */
export async function cancelInvoice(invoiceId: string, reason: string) {
  const eInvoice = await prisma.eInvoice.findUniqueOrThrow({ where: { id: invoiceId } })

  if (!eInvoice.providerInvoiceId) {
    throw new Error('Invoice has no provider ID and cannot be cancelled.')
  }

  if (['CANCELLED', 'DRAFT'].includes(eInvoice.status)) {
    throw new Error(`Invoice is already in status ${eInvoice.status}`)
  }

  const provider = getProvider(eInvoice.businessProfileId)
  const result = await provider.cancelInvoice(eInvoice.providerInvoiceId, reason)

  await appendAuditLog({
    eInvoiceId: invoiceId,
    action: 'CANCEL',
    provider: eInvoice.provider,
    requestBody: JSON.stringify({ reason }),
    responseBody: result.rawResponse,
    statusCode: result.success ? 200 : 400,
    success: result.success,
    errorMessage: result.success ? undefined : result.message,
  })

  if (!result.success) {
    throw new Error(`Cancellation rejected by provider: ${result.message}`)
  }

  const updated = await prisma.eInvoice.update({
    where: { id: invoiceId },
    data: {
      status: 'CANCELLED',
      cancelledAt: new Date(),
      cancellationReason: reason,
    },
  })

  return updated
}

/**
 * Get a single invoice with its audit log.
 */
export async function getInvoice(invoiceId: string) {
  return prisma.eInvoice.findUniqueOrThrow({
    where: { id: invoiceId },
    include: { auditLogs: { orderBy: { createdAt: 'asc' } } },
  })
}

/**
 * List invoices for a business.
 */
export async function listInvoices(params: {
  businessProfileId: string
  status?: EInvoiceStatus
  from?: Date
  to?: Date
  page?: number
  pageSize?: number
}) {
  const { businessProfileId, status, from, to, page = 1, pageSize = 20 } = params
  const skip = (page - 1) * pageSize

  const where = {
    businessProfileId,
    ...(status ? { status } : {}),
    ...(from || to
      ? {
          invoiceDate: {
            ...(from ? { gte: from } : {}),
            ...(to ? { lte: to } : {}),
          },
        }
      : {}),
  }

  const [invoices, total] = await Promise.all([
    prisma.eInvoice.findMany({
      where,
      orderBy: { invoiceDate: 'desc' },
      skip,
      take: pageSize,
    }),
    prisma.eInvoice.count({ where }),
  ])

  return { invoices, total, page, pageSize }
}

// ---------------------------------------------------------------------------
// Transaction → E-Invoice mapping
// ---------------------------------------------------------------------------

export interface CreateInvoiceFromTransactionInput {
  transactionId: string
  provider: EInvoiceProvider
  /** Invoice series/template override (defaults to "1C25TBN" / "01GTKT0/001") */
  invoiceSeries?: string
  invoiceTemplate?: string
}

/**
 * Build and submit an e-invoice directly from a Transaction record.
 *
 * Mapping rules:
 *  - seller   ← BusinessProfile (taxCode, businessName, address)
 *  - buyer    ← Transaction.customer (if linked) or anonymous
 *  - lineItem ← Transaction (amount, vatRate, description)
 *  - date     ← Transaction.date
 *
 * Only REVENUE transactions can generate VAT invoices.
 */
export async function createInvoiceFromTransaction(input: CreateInvoiceFromTransactionInput) {
  const { transactionId, provider: providerType, invoiceSeries, invoiceTemplate } = input

  const transaction = await prisma.transaction.findUniqueOrThrow({
    where: { id: transactionId },
    include: {
      businessProfile: true,
      customer: true,
    },
  })

  if (transaction.type !== 'REVENUE') {
    throw new Error(
      `Only REVENUE transactions can generate e-invoices. Transaction ${transactionId} is ${transaction.type}.`
    )
  }

  const { businessProfile, customer } = transaction

  const payload: CreateInvoicePayload = {
    invoiceTemplate: invoiceTemplate ?? '01GTKT0/001',
    invoiceSeries: invoiceSeries ?? '1C25TBN',
    invoiceDate: transaction.date,
    seller: {
      taxCode: businessProfile.taxCode,
      name: businessProfile.businessName,
      address: businessProfile.address,
      phone: businessProfile.phone,
      email: businessProfile.email ?? undefined,
    },
    buyer: customer
      ? {
          taxCode: customer.taxCode ?? undefined,
          name: customer.name,
          address: customer.address ?? undefined,
          email: customer.email ?? undefined,
          buyerType: customer.taxCode ? 'BUSINESS' : 'INDIVIDUAL',
        }
      : {},
    lineItems: [
      {
        lineNumber: 1,
        description: transaction.description,
        unit: 'Lần',
        quantity: 1,
        unitPrice: Number(transaction.amount),
        lineTotal: Number(transaction.amount),
        vatRate: Number(transaction.vatRate),
        vatAmount: Number(transaction.vatAmount),
      },
    ],
    subtotal: Number(transaction.amount),
    vatAmount: Number(transaction.vatAmount),
    totalAmount: Number(transaction.totalAmount),
    paymentMethod: transaction.paymentMethod === 'CASH' ? 'TM' : 'CK',
    notes: transaction.reference ?? undefined,
  }

  return createAndSubmitInvoice({
    businessProfileId: transaction.businessProfileId,
    taxPeriodId: transaction.taxPeriodId ?? undefined,
    provider: providerType,
    payload,
  })
}
