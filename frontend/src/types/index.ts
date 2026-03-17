// Common shared types

export interface ApiResponse<T> {
  data: T;
  message?: string;
  error?: string;
}

export interface PaginatedResponse<T> {
  data: T[];
  total: number;
  page: number;
  pageSize: number;
}

// Transaction types
export type TransactionType = 'revenue' | 'expense';
export type PaymentMethod = 'cash' | 'bank_transfer' | 'card' | 'other';

export const PAYMENT_METHOD_LABELS: Record<PaymentMethod, string> = {
  cash: 'Tiền mặt',
  bank_transfer: 'Chuyển khoản',
  card: 'Thẻ',
  other: 'Khác',
};

export interface Transaction {
  id: string;
  type: TransactionType;
  date: string; // ISO date string
  amount: number; // VND
  category: string;
  description: string;
  reference?: string;
  paymentMethod?: PaymentMethod;
  createdAt: string;
  updatedAt: string;
}

export type TransactionFormData = Omit<Transaction, 'id' | 'createdAt' | 'updatedAt'>;

// Inventory types
export type InventoryUnit = 'cái' | 'hộp' | 'kg' | 'lít' | 'bộ' | 'chiếc' | 'thùng' | 'gói';

export interface InventoryItem {
  id: string;
  name: string;
  sku: string;
  unit: InventoryUnit;
  quantity: number;
  costPrice: number; // VND - purchase price
  sellPrice: number; // VND - selling price
  category: string;
  description?: string;
  createdAt: string;
  updatedAt: string;
}

export type InventoryFormData = Omit<InventoryItem, 'id' | 'createdAt' | 'updatedAt'>;

// Transaction category options
export const REVENUE_CATEGORIES = [
  'Bán hàng',
  'Dịch vụ',
  'Thu khác',
  'Hoàn tiền',
];

export const EXPENSE_CATEGORIES = [
  'Mua hàng hóa',
  'Chi phí vận hành',
  'Chi phí nhân sự',
  'Chi phí thuê mặt bằng',
  'Chi phí điện nước',
  'Chi phí vận chuyển',
  'Chi phí marketing',
  'Chi phí khác',
];

export const INVENTORY_CATEGORIES = [
  'Hàng hóa',
  'Nguyên vật liệu',
  'Thành phẩm',
  'Công cụ dụng cụ',
  'Khác',
];

// Business profile types
export type BusinessSector = 'trading' | 'manufacturing' | 'services' | 'construction' | 'other';
export type VatStatus = 'registered' | 'not_registered';

export interface PitVatRate {
  vat: number; // percentage
  pit: number; // percentage
}

// PIT/VAT flat rates per Circular 88/2021/TT-BTC
export const SECTOR_RATES: Record<BusinessSector, PitVatRate> = {
  trading: { vat: 1, pit: 0.5 },        // Phân phối, cung cấp hàng hóa
  manufacturing: { vat: 3, pit: 1.5 },   // Sản xuất, vận tải, dịch vụ có gắn hàng hóa, XD bao thầu NVL
  services: { vat: 5, pit: 2 },          // Dịch vụ, XD không bao thầu NVL
  construction: { vat: 3, pit: 1.5 },    // Xây dựng có bao thầu nguyên vật liệu
  other: { vat: 1, pit: 0.5 },           // Hoạt động kinh doanh khác
};

export const SECTOR_LABELS: Record<BusinessSector, string> = {
  trading: 'Phân phối, cung cấp hàng hóa',
  manufacturing: 'Sản xuất, vận tải, dịch vụ có gắn với hàng hóa',
  services: 'Dịch vụ, xây dựng không bao thầu nguyên vật liệu',
  construction: 'Xây dựng có bao thầu nguyên vật liệu',
  other: 'Hoạt động kinh doanh khác',
};

export interface BusinessProfile {
  businessName: string;
  ownerName: string;
  address: string;
  mstCode: string; // Tax ID - 10 or 13 digits
  sector: BusinessSector;
  vatStatus: VatStatus;
  fiscalYearStartMonth: number; // 1–12
  setupCompleted: boolean;
}

export interface SettingsAuditEntry {
  id: string;
  timestamp: string;
  field: string;
  oldValue: string;
  newValue: string;
}

export interface CategoryConfig {
  revenueCategories: string[];
  expenseCategories: string[];
}

// ─── E-Invoice types ───────────────────────────────────────────────────────────

export type EInvoiceStatus = 'draft' | 'sent' | 'confirmed' | 'cancelled';
export type CertificateType = 'usb_token' | 'soft_cert';
export type VatRate = 0 | 5 | 8 | 10;

export const E_INVOICE_STATUS_LABELS: Record<EInvoiceStatus, string> = {
  draft: 'Nháp',
  sent: 'Đã gửi',
  confirmed: 'Đã xác nhận',
  cancelled: 'Đã hủy',
};

export const E_INVOICE_STATUS_COLORS: Record<EInvoiceStatus, string> = {
  draft: 'default',
  sent: 'blue',
  confirmed: 'green',
  cancelled: 'red',
};

export const VAT_RATE_OPTIONS: { label: string; value: VatRate }[] = [
  { label: '0%', value: 0 },
  { label: '5%', value: 5 },
  { label: '8%', value: 8 },
  { label: '10%', value: 10 },
];

export const INVOICE_SERIES_OPTIONS = [
  '1C25TAA',
  '1C25TAB',
  '2C25TAA',
  'C25TAA',
];

export interface InvoiceLineItem {
  id: string;
  description: string;  // Tên hàng hóa/dịch vụ
  unit: string;         // Đơn vị tính
  quantity: number;
  unitPrice: number;    // VND
  vatRate: VatRate;
}

export interface EInvoiceBuyer {
  name: string;
  taxCode?: string;
  address?: string;
  email?: string;
  phone?: string;
}

export interface DigitalCertificate {
  id: string;
  type: CertificateType;
  name: string;
  issuedTo: string;
  expiresAt: string; // ISO date
  createdAt: string;
}

export interface EInvoice {
  id: string;
  invoiceNumber: string;
  series: string;
  issueDate: string;
  buyer: EInvoiceBuyer;
  lineItems: InvoiceLineItem[];
  notes?: string;
  certificateId?: string;
  status: EInvoiceStatus;
  gdtSubmissionCode?: string;
  gdtSubmissionAt?: string;
  cancelReason?: string;
  createdAt: string;
  updatedAt: string;
}

export type EInvoiceFormData = Omit<
  EInvoice,
  'id' | 'invoiceNumber' | 'status' | 'gdtSubmissionCode' | 'gdtSubmissionAt' | 'cancelReason' | 'createdAt' | 'updatedAt'
>;
