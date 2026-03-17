import { create } from 'zustand'
import { persist } from 'zustand/middleware'
import type {
  EInvoice,
  EInvoiceFormData,
  EInvoiceStatus,
  DigitalCertificate,
  CertificateType,
} from '../types'

let invoiceCounter = 1

function generateId(): string {
  return `inv_${Date.now()}_${Math.random().toString(36).slice(2, 7)}`
}

function generateInvoiceNumber(): string {
  const num = String(invoiceCounter++).padStart(7, '0')
  return num
}

function generateCertId(): string {
  return `cert_${Date.now()}_${Math.random().toString(36).slice(2, 7)}`
}

interface InvoiceState {
  invoices: EInvoice[]
  certificates: DigitalCertificate[]
  addInvoice: (data: EInvoiceFormData) => EInvoice
  updateInvoice: (id: string, data: Partial<EInvoiceFormData>) => void
  sendInvoice: (id: string) => void
  cancelInvoice: (id: string, reason: string) => void
  addCertificate: (type: CertificateType, name: string, issuedTo: string, expiresAt: string) => void
  removeCertificate: (id: string) => void
}

const SEED_CERTIFICATES: DigitalCertificate[] = [
  {
    id: 'cert_seed_1',
    type: 'soft_cert',
    name: 'Chứng thư số mềm - Công ty ABC',
    issuedTo: 'Nguyễn Văn A',
    expiresAt: '2027-12-31',
    createdAt: '2026-01-01T00:00:00Z',
  },
]

const SEED_INVOICES: EInvoice[] = [
  {
    id: 'inv_seed_1',
    invoiceNumber: '0000001',
    series: '1C25TAA',
    issueDate: '2026-03-10',
    buyer: {
      name: 'Công ty TNHH Mua Sắm Online',
      taxCode: '0123456789',
      address: '123 Đường Lê Lợi, Q.1, TP.HCM',
      email: 'ketoan@muasam.vn',
    },
    lineItems: [
      {
        id: 'li_seed_1',
        description: 'Hàng hóa điện tử',
        unit: 'cái',
        quantity: 10,
        unitPrice: 500000,
        vatRate: 10,
      },
    ],
    notes: 'Giao hàng trong ngày',
    certificateId: 'cert_seed_1',
    status: 'confirmed',
    gdtSubmissionCode: 'GDT-2026-00001',
    gdtSubmissionAt: '2026-03-10T09:00:00Z',
    createdAt: '2026-03-10T08:00:00Z',
    updatedAt: '2026-03-10T09:00:00Z',
  },
  {
    id: 'inv_seed_2',
    invoiceNumber: '0000002',
    series: '1C25TAA',
    issueDate: '2026-03-14',
    buyer: {
      name: 'Hộ kinh doanh Trần Thị B',
      taxCode: '',
      address: '45 Nguyễn Huệ, Q.1, TP.HCM',
    },
    lineItems: [
      {
        id: 'li_seed_2',
        description: 'Dịch vụ tư vấn',
        unit: 'buổi',
        quantity: 2,
        unitPrice: 1500000,
        vatRate: 10,
      },
    ],
    status: 'draft',
    createdAt: '2026-03-14T10:00:00Z',
    updatedAt: '2026-03-14T10:00:00Z',
  },
]

invoiceCounter = SEED_INVOICES.length + 1

export const useInvoiceStore = create<InvoiceState>()(
  persist(
    (set) => ({
      invoices: SEED_INVOICES,
      certificates: SEED_CERTIFICATES,

      addInvoice: (data) => {
        const now = new Date().toISOString()
        const invoice: EInvoice = {
          ...data,
          id: generateId(),
          invoiceNumber: generateInvoiceNumber(),
          status: 'draft',
          createdAt: now,
          updatedAt: now,
        }
        set((state) => ({ invoices: [invoice, ...state.invoices] }))
        return invoice
      },

      updateInvoice: (id, data) => {
        set((state) => ({
          invoices: state.invoices.map((inv) =>
            inv.id === id ? { ...inv, ...data, updatedAt: new Date().toISOString() } : inv,
          ),
        }))
      },

      sendInvoice: (id) => {
        set((state) => ({
          invoices: state.invoices.map((inv) =>
            inv.id === id
              ? {
                  ...inv,
                  status: 'sent' as EInvoiceStatus,
                  updatedAt: new Date().toISOString(),
                }
              : inv,
          ),
        }))
      },

      cancelInvoice: (id, reason) => {
        set((state) => ({
          invoices: state.invoices.map((inv) =>
            inv.id === id
              ? {
                  ...inv,
                  status: 'cancelled' as EInvoiceStatus,
                  cancelReason: reason,
                  updatedAt: new Date().toISOString(),
                }
              : inv,
          ),
        }))
      },

      addCertificate: (type, name, issuedTo, expiresAt) => {
        const now = new Date().toISOString()
        const cert: DigitalCertificate = {
          id: generateCertId(),
          type,
          name,
          issuedTo,
          expiresAt,
          createdAt: now,
        }
        set((state) => ({ certificates: [...state.certificates, cert] }))
      },

      removeCertificate: (id) => {
        set((state) => ({
          certificates: state.certificates.filter((c) => c.id !== id),
        }))
      },
    }),
    { name: 'vn-accounting-invoices' },
  ),
)

// ─── Pure helper functions (testable without store) ───────────────────────────

export function calcLineItemSubtotal(quantity: number, unitPrice: number): number {
  return quantity * unitPrice
}

export function calcLineItemVat(quantity: number, unitPrice: number, vatRate: number): number {
  return calcLineItemSubtotal(quantity, unitPrice) * (vatRate / 100)
}

export function calcLineItemTotal(quantity: number, unitPrice: number, vatRate: number): number {
  return calcLineItemSubtotal(quantity, unitPrice) + calcLineItemVat(quantity, unitPrice, vatRate)
}

export function calcInvoiceTotals(lineItems: Array<{ quantity: number; unitPrice: number; vatRate: number }>) {
  const subtotal = lineItems.reduce((s, li) => s + calcLineItemSubtotal(li.quantity, li.unitPrice), 0)
  const vatTotal = lineItems.reduce((s, li) => s + calcLineItemVat(li.quantity, li.unitPrice, li.vatRate), 0)
  return { subtotal, vatTotal, grandTotal: subtotal + vatTotal }
}

export function validateInvoiceForm(data: Partial<EInvoiceFormData>): string[] {
  const errors: string[] = []
  if (!data.series?.trim()) errors.push('Ký hiệu hóa đơn là bắt buộc')
  if (!data.issueDate) errors.push('Ngày phát hành là bắt buộc')
  if (!data.buyer?.name?.trim()) errors.push('Tên người mua là bắt buộc')
  if (!data.lineItems || data.lineItems.length === 0) errors.push('Phải có ít nhất một mặt hàng')
  data.lineItems?.forEach((li, idx) => {
    if (!li.description?.trim()) errors.push(`Dòng ${idx + 1}: Tên hàng hóa/dịch vụ là bắt buộc`)
    if (!li.unit?.trim()) errors.push(`Dòng ${idx + 1}: Đơn vị tính là bắt buộc`)
    if (li.quantity <= 0) errors.push(`Dòng ${idx + 1}: Số lượng phải lớn hơn 0`)
    if (li.unitPrice < 0) errors.push(`Dòng ${idx + 1}: Đơn giá không hợp lệ`)
  })
  return errors
}
