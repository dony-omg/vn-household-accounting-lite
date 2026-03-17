/**
 * Viettel-S E-Invoice Adapter
 *
 * Implements InvoiceProvider for Viettel-S (sinvoice.viettel.vn).
 * API docs: https://sinvoice.viettel.vn/docs (vendor sandbox)
 *
 * Auth: OAuth2 bearer token obtained via /api/auth/login.
 * Endpoints:
 *   POST /api/auth/login
 *   POST /api/createInvoice
 *   POST /api/exchangeInvoice   (submit to GDT)
 *   POST /api/cancelInvoice
 *   GET  /api/invoiceStatus/:invoiceId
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

export class ViettelSAdapter implements InvoiceProvider {
  readonly providerName = 'VIETTEL_S'
  private config: ProviderConfig
  private accessToken: string | null = null
  private tokenExpiresAt: Date | null = null

  constructor(config: ProviderConfig) {
    this.config = config
  }

  /** Obtain (or renew) OAuth2 bearer token */
  private async getAccessToken(): Promise<string> {
    if (this.accessToken && this.tokenExpiresAt && this.tokenExpiresAt > new Date()) {
      return this.accessToken
    }

    const body = JSON.stringify({
      username: this.config.username,
      password: this.config.password,
    })

    const response = await httpRequest(
      'POST',
      `${this.config.baseUrl}/api/auth/login`,
      body,
      { 'Content-Type': 'application/json' }
    )

    let parsed: { access_token?: string; expires_in?: number; error?: string } = {}
    try {
      parsed = JSON.parse(response.body)
    } catch {}

    if (!parsed.access_token) {
      throw new Error(`Viettel-S auth failed: ${response.body}`)
    }

    this.accessToken = parsed.access_token
    // Default token lifetime: 3600 seconds; renew 60s before expiry
    const expiresIn = (parsed.expires_in ?? 3600) - 60
    this.tokenExpiresAt = new Date(Date.now() + expiresIn * 1000)
    return this.accessToken
  }

  async createInvoice(payload: CreateInvoicePayload): Promise<SubmitResult> {
    const rawXml = generateInvoiceXml(payload)
    const { valid, errors } = validateInvoiceXml(rawXml)
    if (!valid) throw new Error(`Invalid invoice XML: ${errors.join(', ')}`)

    const { signedXml } = await signInvoiceXml(rawXml, this.config)
    const token = await this.getAccessToken()

    // Viettel-S expects invoice data as JSON with XML embedded in xmlContent field
    const requestBody = JSON.stringify({
      supplierTaxCode: this.config.taxCode,
      templateCode: payload.invoiceTemplate,
      invoiceType: payload.invoiceSeries,
      invoiceDate: payload.invoiceDate.toISOString(),
      xmlContent: Buffer.from(signedXml).toString('base64'),
    })

    const response = await httpRequest(
      'POST',
      `${this.config.baseUrl}/api/createInvoice`,
      requestBody,
      {
        Authorization: `Bearer ${token}`,
        'Content-Type': 'application/json',
        Accept: 'application/json',
      }
    )

    let parsed: { invoiceId?: string; invoiceNo?: string; errorCode?: string; description?: string } = {}
    try {
      parsed = JSON.parse(response.body)
    } catch {}

    if (response.statusCode !== 200 || parsed.errorCode) {
      throw new Error(`Viettel-S createInvoice failed: ${parsed.description ?? response.body}`)
    }

    return {
      providerInvoiceId: parsed.invoiceId ?? '',
      invoiceNumber: parsed.invoiceNo,
      signedXml,
      rawResponse: response.body,
    }
  }

  async submitToGDT(providerInvoiceId: string): Promise<SubmitResult> {
    const token = await this.getAccessToken()
    const requestBody = JSON.stringify({
      supplierTaxCode: this.config.taxCode,
      invoiceId: providerInvoiceId,
    })

    const response = await httpRequest(
      'POST',
      `${this.config.baseUrl}/api/exchangeInvoice`,
      requestBody,
      {
        Authorization: `Bearer ${token}`,
        'Content-Type': 'application/json',
        Accept: 'application/json',
      }
    )

    let parsed: { invoiceId?: string; transactionId?: string; errorCode?: string; description?: string } = {}
    try {
      parsed = JSON.parse(response.body)
    } catch {}

    if (response.statusCode !== 200 || parsed.errorCode) {
      throw new Error(`Viettel-S submitToGDT failed: ${parsed.description ?? response.body}`)
    }

    return {
      providerInvoiceId: parsed.invoiceId ?? providerInvoiceId,
      gdtTransactionId: parsed.transactionId,
      rawResponse: response.body,
    }
  }

  async cancelInvoice(providerInvoiceId: string, reason: string): Promise<CancelResult> {
    const token = await this.getAccessToken()
    const requestBody = JSON.stringify({
      supplierTaxCode: this.config.taxCode,
      invoiceId: providerInvoiceId,
      additionalReferenceDesc: reason,
    })

    const response = await httpRequest(
      'POST',
      `${this.config.baseUrl}/api/cancelInvoice`,
      requestBody,
      {
        Authorization: `Bearer ${token}`,
        'Content-Type': 'application/json',
        Accept: 'application/json',
      }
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
    const token = await this.getAccessToken()
    const url = `${this.config.baseUrl}/api/invoiceStatus/${encodeURIComponent(providerInvoiceId)}?supplierTaxCode=${encodeURIComponent(this.config.taxCode)}`

    const response = await httpRequest('GET', url, '', {
      Authorization: `Bearer ${token}`,
      Accept: 'application/json',
    })

    let parsed: { status?: string; invoiceNo?: string; transactionId?: string; message?: string } = {}
    try {
      parsed = JSON.parse(response.body)
    } catch {}

    // Viettel-S status: ACCEPTED, REJECTED, PENDING, CANCELLED
    return {
      providerInvoiceId,
      status: (parsed.status as LookupResult['status']) ?? 'PENDING',
      invoiceNumber: parsed.invoiceNo,
      gdtTransactionId: parsed.transactionId,
      message: parsed.message,
      rawResponse: response.body,
    }
  }
}
