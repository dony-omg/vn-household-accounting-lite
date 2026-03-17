/**
 * MISA AMIS E-Invoice Adapter
 *
 * Implements InvoiceProvider for MISA AMIS (amis.misa.vn/einvoice).
 * API docs: https://developer.misa.vn/einvoice (vendor sandbox)
 *
 * Auth: API key passed in X-MISA-APIKey header.
 * Endpoints:
 *   POST /api/v3/invoice/create
 *   POST /api/v3/invoice/sendToTax/:invoiceId
 *   POST /api/v3/invoice/cancel/:invoiceId
 *   GET  /api/v3/invoice/:invoiceId/status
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

export class MisaAmisAdapter implements InvoiceProvider {
  readonly providerName = 'MISA_AMIS'
  private config: ProviderConfig

  constructor(config: ProviderConfig) {
    this.config = config
  }

  private commonHeaders(): Record<string, string> {
    return {
      'X-MISA-APIKey': this.config.password, // MISA uses API key in password field
      'Content-Type': 'application/json',
      Accept: 'application/json',
    }
  }

  async createInvoice(payload: CreateInvoicePayload): Promise<SubmitResult> {
    const rawXml = generateInvoiceXml(payload)
    const { valid, errors } = validateInvoiceXml(rawXml)
    if (!valid) throw new Error(`Invalid invoice XML: ${errors.join(', ')}`)

    const { signedXml } = await signInvoiceXml(rawXml, this.config)

    // MISA AMIS accepts invoice in JSON format with XML as a field
    const requestBody = JSON.stringify({
      taxCode: this.config.taxCode,
      templateCode: payload.invoiceTemplate,
      serialNo: payload.invoiceSeries,
      invoiceDate: payload.invoiceDate.toISOString().split('T')[0],
      buyer: {
        taxCode: payload.buyer.taxCode ?? '',
        name: payload.buyer.name ?? '',
        address: payload.buyer.address ?? '',
        email: payload.buyer.email ?? '',
      },
      seller: {
        taxCode: payload.seller.taxCode,
        name: payload.seller.name,
        address: payload.seller.address,
      },
      items: payload.lineItems.map((item) => ({
        lineNum: item.lineNumber,
        itemName: item.description,
        unitName: item.unit,
        quantity: item.quantity,
        unitPrice: item.unitPrice,
        amount: item.lineTotal,
        vatRate: `${item.vatRate}%`,
        vatAmount: item.vatAmount,
      })),
      totalAmount: payload.subtotal,
      totalVatAmount: payload.vatAmount,
      totalPayment: payload.totalAmount,
      signedXmlContent: Buffer.from(signedXml).toString('base64'),
    })

    const response = await httpRequest(
      'POST',
      `${this.config.baseUrl}/api/v3/invoice/create`,
      requestBody,
      this.commonHeaders()
    )

    let parsed: { Success?: boolean; Data?: { InvoiceId?: string; InvoiceNo?: string }; ErrorMessage?: string } = {}
    try {
      parsed = JSON.parse(response.body)
    } catch {}

    if (response.statusCode !== 200 || !parsed.Success) {
      throw new Error(`MISA AMIS createInvoice failed: ${parsed.ErrorMessage ?? response.body}`)
    }

    return {
      providerInvoiceId: parsed.Data?.InvoiceId ?? '',
      invoiceNumber: parsed.Data?.InvoiceNo,
      signedXml,
      rawResponse: response.body,
    }
  }

  async submitToGDT(providerInvoiceId: string): Promise<SubmitResult> {
    const requestBody = JSON.stringify({ taxCode: this.config.taxCode })

    const response = await httpRequest(
      'POST',
      `${this.config.baseUrl}/api/v3/invoice/sendToTax/${encodeURIComponent(providerInvoiceId)}`,
      requestBody,
      this.commonHeaders()
    )

    let parsed: { Success?: boolean; Data?: { InvoiceId?: string; GdtTransactionId?: string }; ErrorMessage?: string } = {}
    try {
      parsed = JSON.parse(response.body)
    } catch {}

    if (response.statusCode !== 200 || !parsed.Success) {
      throw new Error(`MISA AMIS submitToGDT failed: ${parsed.ErrorMessage ?? response.body}`)
    }

    return {
      providerInvoiceId: parsed.Data?.InvoiceId ?? providerInvoiceId,
      gdtTransactionId: parsed.Data?.GdtTransactionId,
      rawResponse: response.body,
    }
  }

  async cancelInvoice(providerInvoiceId: string, reason: string): Promise<CancelResult> {
    const requestBody = JSON.stringify({
      taxCode: this.config.taxCode,
      cancelReason: reason,
    })

    const response = await httpRequest(
      'POST',
      `${this.config.baseUrl}/api/v3/invoice/cancel/${encodeURIComponent(providerInvoiceId)}`,
      requestBody,
      this.commonHeaders()
    )

    let parsed: { Success?: boolean; ErrorMessage?: string } = {}
    try {
      parsed = JSON.parse(response.body)
    } catch {}

    return {
      success: response.statusCode === 200 && parsed.Success === true,
      message: parsed.ErrorMessage,
      rawResponse: response.body,
    }
  }

  async lookupStatus(providerInvoiceId: string): Promise<LookupResult> {
    const url = `${this.config.baseUrl}/api/v3/invoice/${encodeURIComponent(providerInvoiceId)}/status?taxCode=${encodeURIComponent(this.config.taxCode)}`

    const response = await httpRequest('GET', url, '', this.commonHeaders())

    let parsed: {
      Success?: boolean
      Data?: {
        Status?: string // 1=Accepted, 2=Rejected, 3=Pending, 4=Cancelled
        InvoiceNo?: string
        GdtTransactionId?: string
        Message?: string
      }
    } = {}
    try {
      parsed = JSON.parse(response.body)
    } catch {}

    const statusMap: Record<string, LookupResult['status']> = {
      '1': 'ACCEPTED',
      '2': 'REJECTED',
      '3': 'PENDING',
      '4': 'CANCELLED',
    }

    return {
      providerInvoiceId,
      status: statusMap[parsed.Data?.Status ?? ''] ?? 'PENDING',
      invoiceNumber: parsed.Data?.InvoiceNo,
      gdtTransactionId: parsed.Data?.GdtTransactionId,
      message: parsed.Data?.Message,
      rawResponse: response.body,
    }
  }
}
