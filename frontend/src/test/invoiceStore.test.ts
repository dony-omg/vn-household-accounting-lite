import { describe, it, expect } from 'vitest'
import {
  calcLineItemSubtotal,
  calcLineItemVat,
  calcLineItemTotal,
  calcInvoiceTotals,
  validateInvoiceForm,
} from '../store/invoiceStore'
import type { EInvoiceFormData } from '../types'

describe('calcLineItemSubtotal', () => {
  it('returns quantity * unitPrice', () => {
    expect(calcLineItemSubtotal(3, 100000)).toBe(300000)
  })

  it('returns 0 when quantity is 0', () => {
    expect(calcLineItemSubtotal(0, 100000)).toBe(0)
  })
})

describe('calcLineItemVat', () => {
  it('calculates 10% VAT correctly', () => {
    expect(calcLineItemVat(2, 500000, 10)).toBe(100000)
  })

  it('calculates 0% VAT as 0', () => {
    expect(calcLineItemVat(5, 200000, 0)).toBe(0)
  })

  it('calculates 5% VAT correctly', () => {
    expect(calcLineItemVat(1, 1000000, 5)).toBe(50000)
  })
})

describe('calcLineItemTotal', () => {
  it('equals subtotal + vat', () => {
    const q = 2
    const price = 500000
    const vat = 10
    expect(calcLineItemTotal(q, price, vat)).toBe(1100000)
  })
})

describe('calcInvoiceTotals', () => {
  it('sums multiple line items correctly', () => {
    const items = [
      { quantity: 2, unitPrice: 500000, vatRate: 10 },
      { quantity: 1, unitPrice: 200000, vatRate: 0 },
    ]
    const { subtotal, vatTotal, grandTotal } = calcInvoiceTotals(items)
    expect(subtotal).toBe(1200000)   // 1000000 + 200000
    expect(vatTotal).toBe(100000)    // 100000 + 0
    expect(grandTotal).toBe(1300000)
  })

  it('returns zeros for empty line items', () => {
    const { subtotal, vatTotal, grandTotal } = calcInvoiceTotals([])
    expect(subtotal).toBe(0)
    expect(vatTotal).toBe(0)
    expect(grandTotal).toBe(0)
  })
})

describe('validateInvoiceForm', () => {
  const validForm: Partial<EInvoiceFormData> = {
    series: '1C25TAA',
    issueDate: '2026-03-17',
    buyer: { name: 'Công ty ABC' },
    lineItems: [
      { id: 'li1', description: 'Hàng hóa', unit: 'cái', quantity: 1, unitPrice: 100000, vatRate: 10 },
    ],
  }

  it('passes with valid data', () => {
    expect(validateInvoiceForm(validForm)).toHaveLength(0)
  })

  it('requires series', () => {
    const errors = validateInvoiceForm({ ...validForm, series: '' })
    expect(errors).toContain('Ký hiệu hóa đơn là bắt buộc')
  })

  it('requires issueDate', () => {
    const errors = validateInvoiceForm({ ...validForm, issueDate: '' })
    expect(errors).toContain('Ngày phát hành là bắt buộc')
  })

  it('requires buyer name', () => {
    const errors = validateInvoiceForm({ ...validForm, buyer: { name: '' } })
    expect(errors).toContain('Tên người mua là bắt buộc')
  })

  it('requires at least one line item', () => {
    const errors = validateInvoiceForm({ ...validForm, lineItems: [] })
    expect(errors).toContain('Phải có ít nhất một mặt hàng')
  })

  it('requires line item description', () => {
    const items = [{ id: 'li1', description: '', unit: 'cái', quantity: 1, unitPrice: 100000, vatRate: 10 as const }]
    const errors = validateInvoiceForm({ ...validForm, lineItems: items })
    expect(errors.some((e) => e.includes('Tên hàng hóa/dịch vụ'))).toBe(true)
  })

  it('requires line item unit', () => {
    const items = [{ id: 'li1', description: 'Hàng', unit: '', quantity: 1, unitPrice: 100000, vatRate: 10 as const }]
    const errors = validateInvoiceForm({ ...validForm, lineItems: items })
    expect(errors.some((e) => e.includes('Đơn vị tính'))).toBe(true)
  })

  it('rejects zero or negative quantity', () => {
    const items = [{ id: 'li1', description: 'Hàng', unit: 'cái', quantity: 0, unitPrice: 100000, vatRate: 10 as const }]
    const errors = validateInvoiceForm({ ...validForm, lineItems: items })
    expect(errors.some((e) => e.includes('Số lượng'))).toBe(true)
  })

  it('rejects negative unit price', () => {
    const items = [{ id: 'li1', description: 'Hàng', unit: 'cái', quantity: 1, unitPrice: -1000, vatRate: 10 as const }]
    const errors = validateInvoiceForm({ ...validForm, lineItems: items })
    expect(errors.some((e) => e.includes('Đơn giá'))).toBe(true)
  })
})
