/**
 * Viettel-S E-Invoice Adapter
 *
 * Implements InvoiceProvider for Viettel S-Invoice (sinvoice.viettel.vn).
 *
 * API reference (EN): http://viettelsolution.com.vn/san-pham/tai-lieu-api-hoa-don-dien-tu-tieng-anh-einvocie-api-document.81.html
 * Regulatory context: Circular 32/2025/TT-BTC
 *
 * Auth: HTTP Basic Auth — Base64("taxCode:password") in Authorization header.
 *
 * Base URLs:
 *   Sandbox:    https://demo-sinvoice.viettel.vn:8443/InvoiceAPI/InvoiceWS/
 *   Production: https://api-sinvoice.viettel.vn:8443/InvoiceAPI/InvoiceWS/
 *
 * Endpoints:
 *   POST /createInvoice/{taxCode}          — Create and issue invoice (real-time GDT clearance)
 *   POST /cancelInvoice/{taxCode}          — Cancel a submitted invoice
 *   POST /adjustInvoice/{taxCode}          — Adjust an invoice (after GDT acceptance)
 *   POST /replaceInvoice/{taxCode}         — Replace an invoice (before tax declaration)
 *   GET  /getInvoice/{taxCode}/{invoiceNo} — Retrieve invoice status by invoice number
 */

import * as https from 'https'
import * as http from 'http'
import { URL } from 'url'
import {
  InvoiceProvider,
  CreateInvoicePayload,
  SubmitResult,
  LookupResult,
  CancelResult,
  ProviderConfig,
} from '../invoiceProvider.interface'
import { generateInvoiceXml, validateInvoiceXml } from '../xmlGenerator'
import { signInvoiceXml } from '../digitalSigner'

/** Build Basic Auth header from taxCode + password (Viettel S-Invoice convention) */
function basicAuth(taxCode: string, password: string): string {
  return `Basic ${Buffer.from(`${taxCode}:${password}`).toString('base64')}`
}

async function httpRequest(
  method: string,
  urlStr: string,
  body: string,
  headers: Record<string, string>
): Promise<{ statusCode: number; body: string }> {
  return new Promise((resolve, reject) => {
    const url = new URL(urlStr)
    const isHttps = url.protocol === 'https:'
    const options = {
      hostname: url.hostname,
      port: url.port ? parseInt(url.port) : isHttps ? 443 : 80,
      path: url.pathname + url.search,
      method,
      headers: { ...headers, 'Content-Length': Buffer.byteLength(body) },
    }
    const req = (isHttps ? https : http).request(options, (res) => {
      let data = ''
      res.on('data', (chunk: Buffer) => (data += chunk.toString()))
      res.on('end', () => resolve({ statusCode: res.statusCode ?? 0, body: data }))
    })
    req.on('error', reject)
    if (body) req.write(body)
    req.end()
  })
}

/** Exponential backoff retry for transient provider/GDT outages */
async function withRetry<T>(
  fn: () => Promise<T>,
  maxAttempts = 3,
  baseDelayMs = 1000
): Promise<T> {
  let lastError: unknown
  for (let attempt = 1; attempt <= maxAttempts; attempt++) {
    try {
      return await fn()
    } catch (err) {
      lastError = err
      if (attempt < maxAttempts) {
        // Exponential backoff: 1s, 2s, 4s
        await new Promise((resolve) => setTimeout(resolve, baseDelayMs * 2 ** (attempt - 1)))
      }
    }
  }
  throw lastError
}

export class ViettelSAdapter implements InvoiceProvider {
  readonly providerName = 'VIETTEL_S'
  private config: ProviderConfig

  constructor(config: ProviderConfig) {
    this.config = config
  }

  private get authHeader(): string {
    return basicAuth(this.config.taxCode, this.config.password)
  }

  async createInvoice(payload: CreateInvoicePayload): Promise<SubmitResult> {
    const rawXml = generateInvoiceXml(payload)
    const { valid, errors } = validateInvoiceXml(rawXml)
    if (!valid) throw new Error(`Invalid invoice XML: ${errors.join(', ')}`)

    const { signedXml } = await signInvoiceXml(rawXml, this.config)

    // Viettel S-Invoice expects JSON with invoice data; XML is embedded as base64
    const requestBody = JSON.stringify({
      supplierTaxCode: this.config.taxCode,
      templateCode: payload.invoiceTemplate,
      invoiceType: payload.invoiceSeries,
      invoiceDate: payload.invoiceDate.toISOString(),
      buyerName: payload.buyer.name ?? '',
      buyerTaxCode: payload.buyer.taxCode ?? '',
      buyerAddress: payload.buyer.address ?? '',
      buyerEmail: payload.buyer.email ?? '',
      paymentType: payload.paymentMethod ?? 'TM/CK',
      lineItems: payload.lineItems.map((li) => ({
        lineNumber: li.lineNumber,
        itemName: li.description,
        unitName: li.unit,
        quantity: li.quantity,
        unitPrice: li.unitPrice,
        itemTotalAmountWithoutTax: li.lineTotal,
        taxPercentage: li.vatRate,
        taxAmount: li.vatAmount,
      })),
      totalAmountWithoutTax: payload.subtotal,
      totalTaxAmount: payload.vatAmount,
      totalAmountWithTax: payload.totalAmount,
      xmlContent: Buffer.from(signedXml).toString('base64'),
    })

    const url = `${this.config.baseUrl}/createInvoice/${encodeURIComponent(this.config.taxCode)}`

    const response = await withRetry(() =>
      httpRequest('POST', url, requestBody, {
        Authorization: this.authHeader,
        'Content-Type': 'application/json',
        Accept: 'application/json',
      })
    )

    let parsed: {
      result?: { invoiceId?: string; invoiceNo?: string; transactionId?: string }
      errorCode?: string
      description?: string
    } = {}
    try {
      parsed = JSON.parse(response.body)
    } catch {}

    if (response.statusCode !== 200 || parsed.errorCode) {
      throw new Error(`Viettel-S createInvoice failed: ${parsed.description ?? response.body}`)
    }

    return {
      providerInvoiceId: parsed.result?.invoiceId ?? '',
      invoiceNumber: parsed.result?.invoiceNo,
      gdtTransactionId: parsed.result?.transactionId,
      signedXml,
      rawResponse: response.body,
    }
  }

  /**
   * Viettel S-Invoice submits to GDT automatically on createInvoice.
   * This method is a no-op that returns the existing IDs for API compatibility.
   */
  async submitToGDT(providerInvoiceId: string): Promise<SubmitResult> {
    // Viettel-S clears invoices with GDT in real-time during createInvoice.
    // Nothing to do here — return a passthrough result.
    return {
      providerInvoiceId,
      rawResponse: JSON.stringify({ note: 'GDT submission is automatic on createInvoice for Viettel-S' }),
    }
  }

  async cancelInvoice(providerInvoiceId: string, reason: string): Promise<CancelResult> {
    const requestBody = JSON.stringify({
      supplierTaxCode: this.config.taxCode,
      invoiceId: providerInvoiceId,
      strIReason: reason,
    })

    const url = `${this.config.baseUrl}/cancelInvoice/${encodeURIComponent(this.config.taxCode)}`

    const response = await withRetry(() =>
      httpRequest('POST', url, requestBody, {
        Authorization: this.authHeader,
        'Content-Type': 'application/json',
        Accept: 'application/json',
      })
    )

    let parsed: { result?: boolean; errorCode?: string; description?: string } = {}
    try {
      parsed = JSON.parse(response.body)
    } catch {}

    const success = response.statusCode === 200 && parsed.result === true
    return {
      success,
      message: parsed.description,
      rawResponse: response.body,
    }
  }

  async lookupStatus(providerInvoiceId: string): Promise<LookupResult> {
    // Viettel-S lookup is by invoiceNo (not by internal invoiceId).
    // The invoiceNo is stored separately; fall back to treating providerInvoiceId as invoiceNo.
    const url = `${this.config.baseUrl}/getInvoice/${encodeURIComponent(this.config.taxCode)}/${encodeURIComponent(providerInvoiceId)}`

    const response = await withRetry(() =>
      httpRequest('GET', url, '', {
        Authorization: this.authHeader,
        Accept: 'application/json',
      })
    )

    let parsed: {
      result?: {
        invoiceStatus?: string
        invoiceNo?: string
        transactionId?: string
        description?: string
      }
    } = {}
    try {
      parsed = JSON.parse(response.body)
    } catch {}

    // Map Viettel status codes to our internal statuses
    const viettelStatus = parsed.result?.invoiceStatus ?? 'PENDING'
    const statusMap: Record<string, LookupResult['status']> = {
      '1': 'ACCEPTED',   // GDT accepted
      '2': 'CANCELLED',  // Cancelled
      '3': 'REJECTED',   // GDT rejected
      ACCEPTED: 'ACCEPTED',
      CANCELLED: 'CANCELLED',
      REJECTED: 'REJECTED',
    }

    return {
      providerInvoiceId,
      status: statusMap[viettelStatus] ?? 'PENDING',
      invoiceNumber: parsed.result?.invoiceNo,
      gdtTransactionId: parsed.result?.transactionId,
      message: parsed.result?.description,
      rawResponse: response.body,
    }
  }
}
