/**
 * XML Invoice Generator — TCVN 7815-1 Compliant
 *
 * Generates e-invoice XML payloads conforming to the Vietnamese
 * e-invoice standard (TCVN 7815-1) as required by Decree 123/2020/ND-CP
 * and Circular 78/2021/TT-BTC.
 *
 * The output XML structure follows the GDT-published schema at:
 * https://www.gdt.gov.vn/wps/portal/home/hoadondientu
 *
 * Note: In a production environment, validate the output against the
 * official TCVN XSD schema before submission.
 */

import { CreateInvoicePayload, InvoiceLineItem } from './invoiceProvider.interface'

/** Escape special XML characters */
function xmlEscape(str: string | undefined | null): string {
  if (str == null) return ''
  return str
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&apos;')
}

/** Format a Date to Vietnamese invoice date string: dd/MM/yyyy */
function formatDate(d: Date): string {
  const dd = String(d.getDate()).padStart(2, '0')
  const mm = String(d.getMonth() + 1).padStart(2, '0')
  const yyyy = d.getFullYear()
  return `${dd}/${mm}/${yyyy}`
}

/** Format a Date to ISO 8601 datetime string for XML */
function formatDateTime(d: Date): string {
  return d.toISOString()
}

/** Format VND amount with 2 decimal places */
function fmtAmount(n: number): string {
  return n.toFixed(2)
}

/** Convert a number to Vietnamese words (simplified — provider usually generates this) */
export function numberToVietnameseWords(amount: number): string {
  // Simplified placeholder — in production use a full converter library
  const units = ['', 'một', 'hai', 'ba', 'bốn', 'năm', 'sáu', 'bảy', 'tám', 'chín']
  if (amount === 0) return 'Không đồng'
  const billions = Math.floor(amount / 1_000_000_000)
  const millions = Math.floor((amount % 1_000_000_000) / 1_000_000)
  const thousands = Math.floor((amount % 1_000_000) / 1_000)
  const remainder = Math.floor(amount % 1_000)
  const parts: string[] = []
  if (billions > 0) parts.push(`${units[billions] ?? billions} tỷ`)
  if (millions > 0) parts.push(`${millions} triệu`)
  if (thousands > 0) parts.push(`${thousands} nghìn`)
  if (remainder > 0) parts.push(`${remainder}`)
  return parts.join(' ') + ' đồng'
}

/** Generate XML for a single line item */
function lineItemXml(item: InvoiceLineItem): string {
  return `      <HHDVu>
        <STT>${item.lineNumber}</STT>
        <TenHHDV>${xmlEscape(item.description)}</TenHHDV>
        <DVTinh>${xmlEscape(item.unit)}</DVTinh>
        <SLuong>${item.quantity}</SLuong>
        <DGia>${fmtAmount(item.unitPrice)}</DGia>
        <ThTien>${fmtAmount(item.lineTotal)}</ThTien>
        <TSuat>${item.vatRate}%</TSuat>
        <TThue>${fmtAmount(item.vatAmount)}</TThue>
      </HHDVu>`
}

/**
 * Generate a TCVN 7815-1 compliant invoice XML string.
 *
 * The root element <HDon> (Hóa đơn) wraps:
 *   - <TTChung>: invoice header / metadata
 *   - <NDHDon>: invoice body (seller, buyer, line items, totals)
 *
 * @param payload - Invoice data
 * @param invoiceNumber - Sequential invoice number (may be blank for DRAFT)
 * @returns Raw XML string (unsigned)
 */
export function generateInvoiceXml(
  payload: CreateInvoicePayload,
  invoiceNumber?: string
): string {
  const now = new Date()
  const lineItemsXml = payload.lineItems.map(lineItemXml).join('\n')
  const totalWords =
    payload.totalAmountInWords ?? numberToVietnameseWords(Math.round(payload.totalAmount))

  return `<?xml version="1.0" encoding="UTF-8"?>
<HDon xmlns="http://laphoadon.gdt.gov.vn/2014/09/laphoadon/request"
      xmlns:xsi="http://www.w3.org/2001/XMLSchema-instance">
  <DLHDon>
    <TTChung>
      <PBan>2.0.1</PBan>
      <THDon>Hóa đơn giá trị gia tăng</THDon>
      <KHMSHDon>${xmlEscape(payload.invoiceTemplate)}</KHMSHDon>
      <KHHDon>${xmlEscape(payload.invoiceSeries)}</KHHDon>
      <SHDon>${xmlEscape(invoiceNumber ?? '')}</SHDon>
      <NLap>${formatDate(payload.invoiceDate)}</NLap>
      <DVTTe>VND</DVTTe>
      <TGia>1</TGia>
      <HTTToan>${xmlEscape(payload.paymentMethod ?? 'TM/CK')}</HTTToan>
      <TDLap>${formatDateTime(now)}</TDLap>
    </TTChung>
    <NDHDon>
      <NBan>
        <MST>${xmlEscape(payload.seller.taxCode)}</MST>
        <Ten>${xmlEscape(payload.seller.name)}</Ten>
        <DChi>${xmlEscape(payload.seller.address)}</DChi>
        <SDThoai>${xmlEscape(payload.seller.phone)}</SDThoai>
        <DCTDTu>${xmlEscape(payload.seller.email)}</DCTDTu>
        <STKNHang>${xmlEscape(payload.seller.bankAccount)}</STKNHang>
        <TNHang>${xmlEscape(payload.seller.bankName)}</TNHang>
      </NBan>
      <NMua>
        <Ten>${xmlEscape(payload.buyer.name)}</Ten>
        <MST>${xmlEscape(payload.buyer.taxCode)}</MST>
        <DChi>${xmlEscape(payload.buyer.address)}</DChi>
        <DCTDTu>${xmlEscape(payload.buyer.email)}</DCTDTu>
      </NMua>
      <DSHHDVu>
${lineItemsXml}
      </DSHHDVu>
      <TToan>
        <TgTCThue>${fmtAmount(payload.subtotal)}</TgTCThue>
        <TgTThue>${fmtAmount(payload.vatAmount)}</TgTThue>
        <TgTTTBSo>${fmtAmount(payload.totalAmount)}</TgTTTBSo>
        <TgTTTBChu>${xmlEscape(totalWords)}</TgTTTBChu>
      </TToan>
    </NDHDon>
  </DLHDon>
</HDon>`
}

/**
 * Validate that an XML string contains the required TCVN 7815-1 elements.
 * Returns true if the basic structural requirements are met.
 *
 * In a production deployment, replace with full XSD schema validation
 * using a library like `libxmljs2`.
 */
export function validateInvoiceXml(xml: string): { valid: boolean; errors: string[] } {
  const errors: string[] = []
  const required = [
    '<HDon',
    '<TTChung>',
    '<NDHDon>',
    '<NBan>',
    '<MST>',
    '<DSHHDVu>',
    '<TToan>',
    '<TgTCThue>',
    '<TgTThue>',
    '<TgTTTBSo>',
  ]
  for (const tag of required) {
    if (!xml.includes(tag)) {
      errors.push(`Missing required element: ${tag}`)
    }
  }
  return { valid: errors.length === 0, errors }
}
