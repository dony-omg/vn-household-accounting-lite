/**
 * InvoiceProvider Interface — VN-Household-Accounting-Lite
 *
 * Pluggable interface for Vietnamese e-invoice vendors.
 * Each provider (VNPT, Viettel-S, MISA AMIS) implements this contract
 * without coupling business logic to vendor-specific APIs.
 *
 * Regulatory context: Decree 123/2020/ND-CP requires all household
 * businesses (HKD) to use registered e-invoice portals.
 */

export interface InvoiceLineItem {
  /** STT — line number */
  lineNumber: number
  /** Tên hàng hóa/dịch vụ */
  description: string
  /** Đơn vị tính */
  unit: string
  /** Số lượng */
  quantity: number
  /** Đơn giá (pre-VAT, VND) */
  unitPrice: number
  /** Thành tiền = quantity × unitPrice */
  lineTotal: number
  /** Thuế suất GTGT (0, 5, or 10) */
  vatRate: number
  /** Tiền thuế dòng */
  vatAmount: number
}

export interface CreateInvoicePayload {
  /** Mẫu số hóa đơn (e.g., "01GTKT0/001") */
  invoiceTemplate: string
  /** Ký hiệu hóa đơn (e.g., "1C25TBN") */
  invoiceSeries: string
  /** Ngày lập hóa đơn */
  invoiceDate: Date
  /** Thông tin người bán */
  seller: {
    taxCode: string
    name: string
    address: string
    phone?: string
    email?: string
    bankAccount?: string
    bankName?: string
  }
  /** Thông tin người mua */
  buyer: {
    taxCode?: string
    name?: string
    address?: string
    email?: string
    buyerType?: 'BUSINESS' | 'INDIVIDUAL'
  }
  /** Chi tiết hàng hóa/dịch vụ */
  lineItems: InvoiceLineItem[]
  /** Cộng tiền hàng (pre-VAT) */
  subtotal: number
  /** Tổng tiền thuế GTGT */
  vatAmount: number
  /** Tổng cộng tiền thanh toán */
  totalAmount: number
  /** Tiền viết bằng chữ (optional; providers may generate this) */
  totalAmountInWords?: string
  /** Payment method */
  paymentMethod?: string
  /** Additional notes */
  notes?: string
}

export interface SubmitResult {
  /** Provider-assigned invoice ID / mã hóa đơn */
  providerInvoiceId: string
  /** GDT transaction ID (mã giao dịch CQT) */
  gdtTransactionId?: string
  /** Assigned invoice number */
  invoiceNumber?: string
  /** Signed XML payload stored by provider */
  signedXml?: string
  /** Raw API response for audit log */
  rawResponse: string
}

export interface LookupResult {
  providerInvoiceId: string
  status: 'ACCEPTED' | 'REJECTED' | 'PENDING' | 'CANCELLED'
  invoiceNumber?: string
  gdtTransactionId?: string
  message?: string
  rawResponse: string
}

export interface CancelResult {
  success: boolean
  message?: string
  rawResponse: string
}

/**
 * InvoiceProvider — implemented by each vendor adapter.
 * Every method logs its request/response via the audit log service.
 */
export interface InvoiceProvider {
  readonly providerName: string

  /**
   * Generate a signed XML invoice and submit to the GDT portal via the
   * provider's API. Returns submission details for storage.
   */
  createInvoice(payload: CreateInvoicePayload): Promise<SubmitResult>

  /**
   * Submit a previously generated (draft) invoice to the GDT portal.
   * Used when creation and submission are decoupled.
   */
  submitToGDT(providerInvoiceId: string): Promise<SubmitResult>

  /**
   * Cancel a submitted invoice. Only allowed before acceptance or
   * within the GDT cancellation window.
   */
  cancelInvoice(providerInvoiceId: string, reason: string): Promise<CancelResult>

  /**
   * Look up the current status of an invoice by its provider-assigned ID.
   */
  lookupStatus(providerInvoiceId: string): Promise<LookupResult>
}

/** Configuration injected into each provider adapter */
export interface ProviderConfig {
  /** API base URL (sandbox or production) */
  baseUrl: string
  /** Provider-issued API username / account */
  username: string
  /** Provider-issued API password / secret */
  password: string
  /** Tax code of the issuing business */
  taxCode: string
  /** Digital signing config */
  signing?: {
    /** Path to PKCS#12 (.p12) soft certificate */
    certPath?: string
    /** Certificate passphrase */
    certPassphrase?: string
    /** USB token PKCS#11 library path (e.g., /usr/lib/libCryptoki2.so) */
    pkcs11LibPath?: string
    /** PKCS#11 slot ID */
    pkcs11SlotId?: number
    /** PKCS#11 token PIN */
    pkcs11Pin?: string
  }
}
