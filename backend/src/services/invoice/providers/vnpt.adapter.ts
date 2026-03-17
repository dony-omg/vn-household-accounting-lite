/**
 * VNPT E-Invoice Adapter
 *
 * Implements InvoiceProvider for VNPT E-Invoice (hóa đơn điện tử VNPT).
 * API docs: https://hddt.vnpt.vn/api-docs (vendor sandbox)
 *
 * Auth: Basic auth (username + password) or API key in header.
 * Endpoints:
 *   POST /services/invoiceapi/createInvoice
 *   POST /services/invoiceapi/publishInvoice
 *   POST /services/invoiceapi/cancelInvoice
 *   GET  /services/invoiceapi/getInvoiceStatus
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

/** Minimal HTTP client using Node.js built-ins (no axios dependency) */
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

export class VnptAdapter implements InvoiceProvider {
  readonly providerName = 'VNPT'
  private config: ProviderConfig

  constructor(config: ProviderConfig) {
    this.config = config
  }

  private authHeader(): string {
    const credentials = Buffer.from(`${this.config.username}:${this.config.password}`).toString('base64')
    return `Basic ${credentials}`
  }

  async createInvoice(payload: CreateInvoicePayload): Promise<SubmitResult> {
    // 1. Generate XML
    const rawXml = generateInvoiceXml(payload)

    // 2. Validate XML structure
    const { valid, errors } = validateInvoiceXml(rawXml)
    if (!valid) {
      throw new Error(`Invalid invoice XML: ${errors.join(', ')}`)
    }

    // 3. Sign the XML
    const { signedXml } = await signInvoiceXml(rawXml, this.config)

    // 4. Submit to VNPT API
    const requestBody = JSON.stringify({
      xmlInvoice: Buffer.from(signedXml).toString('base64'),
      userName: this.config.username,
      pattern: payload.invoiceTemplate,
      serial: payload.invoiceSeries,
    })

    const response = await httpRequest(
      'POST',
      `${this.config.baseUrl}/services/invoiceapi/createInvoice`,
      requestBody,
      {
        Authorization: this.authHeader(),
        'Content-Type': 'application/json',
        Accept: 'application/json',
      }
    )

    let parsed: { ERR_CODE?: string; ID_INV?: string; INVOICE_NO?: string; KEY?: string } = {}
    try {
      parsed = JSON.parse(response.body)
    } catch {
      // Response may be non-JSON in error cases
    }

    if (response.statusCode !== 200 || (parsed.ERR_CODE && parsed.ERR_CODE !== '0')) {
      throw new Error(
        `VNPT createInvoice failed [${response.statusCode}]: ${response.body}`
      )
    }

    return {
      providerInvoiceId: parsed.ID_INV ?? parsed.KEY ?? '',
      invoiceNumber: parsed.INVOICE_NO,
      signedXml,
      rawResponse: response.body,
    }
  }

  async submitToGDT(providerInvoiceId: string): Promise<SubmitResult> {
    const requestBody = JSON.stringify({
      userName: this.config.username,
      idInv: providerInvoiceId,
    })

    const response = await httpRequest(
      'POST',
      `${this.config.baseUrl}/services/invoiceapi/publishInvoice`,
      requestBody,
      {
        Authorization: this.authHeader(),
        'Content-Type': 'application/json',
        Accept: 'application/json',
      }
    )

    let parsed: { ERR_CODE?: string; ID_INV?: string; TRANSACTION_ID?: string } = {}
    try {
      parsed = JSON.parse(response.body)
    } catch {}

    if (response.statusCode !== 200 || (parsed.ERR_CODE && parsed.ERR_CODE !== '0')) {
      throw new Error(`VNPT submitToGDT failed [${response.statusCode}]: ${response.body}`)
    }

    return {
      providerInvoiceId: parsed.ID_INV ?? providerInvoiceId,
      gdtTransactionId: parsed.TRANSACTION_ID,
      rawResponse: response.body,
    }
  }

  async cancelInvoice(providerInvoiceId: string, reason: string): Promise<CancelResult> {
    const requestBody = JSON.stringify({
      userName: this.config.username,
      idInv: providerInvoiceId,
      strIssueDate: new Date().toISOString(),
      type: '1', // Type 1 = cancel
      additionalReferenceDesc: reason,
    })

    const response = await httpRequest(
      'POST',
      `${this.config.baseUrl}/services/invoiceapi/cancelInvoice`,
      requestBody,
      {
        Authorization: this.authHeader(),
        'Content-Type': 'application/json',
        Accept: 'application/json',
      }
    )

    let parsed: { ERR_CODE?: string; ERR_MSG?: string } = {}
    try {
      parsed = JSON.parse(response.body)
    } catch {}

    const success = response.statusCode === 200 && (!parsed.ERR_CODE || parsed.ERR_CODE === '0')
    return {
      success,
      message: parsed.ERR_MSG,
      rawResponse: response.body,
    }
  }

  async lookupStatus(providerInvoiceId: string): Promise<LookupResult> {
    const url = `${this.config.baseUrl}/services/invoiceapi/getInvoiceStatus?userName=${encodeURIComponent(this.config.username)}&idInv=${encodeURIComponent(providerInvoiceId)}`

    const response = await httpRequest('GET', url, '', {
      Authorization: this.authHeader(),
      Accept: 'application/json',
    })

    let parsed: { ERR_CODE?: string; STATUS?: string; INVOICE_NO?: string; TRANSACTION_ID?: string; ERR_MSG?: string } = {}
    try {
      parsed = JSON.parse(response.body)
    } catch {}

    // VNPT status codes: 0=Accepted, 1=Pending, 2=Rejected, 3=Cancelled
    const statusMap: Record<string, LookupResult['status']> = {
      '0': 'ACCEPTED',
      '1': 'PENDING',
      '2': 'REJECTED',
      '3': 'CANCELLED',
    }

    return {
      providerInvoiceId,
      status: statusMap[parsed.STATUS ?? ''] ?? 'PENDING',
      invoiceNumber: parsed.INVOICE_NO,
      gdtTransactionId: parsed.TRANSACTION_ID,
      message: parsed.ERR_MSG,
      rawResponse: response.body,
    }
  }
}
