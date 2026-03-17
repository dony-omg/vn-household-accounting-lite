import { create } from 'zustand'
import { persist } from 'zustand/middleware'

export type ContactType = 'customer' | 'supplier'
export type DebtStatus = 'current' | 'overdue_30' | 'overdue_60' | 'overdue_90plus'

export interface Contact {
  id: string
  type: ContactType
  name: string
  phone: string
  email: string
  address: string
  taxCode: string
  notes: string
  outstandingDebt: number // positive = they owe us (AR); negative = we owe them (AP)
  lastTransactionDate: string | null
  createdAt: string
  updatedAt: string
}

export type ContactFormData = Omit<Contact, 'id' | 'createdAt' | 'updatedAt'>

export interface DebtEntry {
  id: string
  contactId: string
  description: string
  amount: number // positive = AR, negative = AP
  dueDate: string
  invoiceRef: string
  isPaid: boolean
  createdAt: string
}

export type DebtEntryFormData = Omit<DebtEntry, 'id' | 'createdAt'>

function generateId(prefix: string) {
  return `${prefix}_${Date.now()}_${Math.random().toString(36).slice(2, 6)}`
}

const SEED_CONTACTS: Contact[] = [
  {
    id: 'cnt_1',
    type: 'customer',
    name: 'Công ty TNHH ABC',
    phone: '0901234567',
    email: 'abc@example.com',
    address: '123 Nguyễn Trãi, Q1, TP.HCM',
    taxCode: '0123456789',
    notes: 'Khách hàng lâu năm',
    outstandingDebt: 15_000_000,
    lastTransactionDate: '2026-02-28',
    createdAt: '2025-06-01T00:00:00Z',
    updatedAt: '2026-02-28T00:00:00Z',
  },
  {
    id: 'cnt_2',
    type: 'customer',
    name: 'Cửa hàng XYZ',
    phone: '0912345678',
    email: 'xyz@gmail.com',
    address: '45 Lê Lợi, Đà Nẵng',
    taxCode: '',
    notes: '',
    outstandingDebt: 8_500_000,
    lastTransactionDate: '2026-03-10',
    createdAt: '2025-09-01T00:00:00Z',
    updatedAt: '2026-03-10T00:00:00Z',
  },
  {
    id: 'cnt_3',
    type: 'customer',
    name: 'Nguyễn Văn Minh',
    phone: '0987654321',
    email: 'minh.nv@gmail.com',
    address: '78 Bà Triệu, Hà Nội',
    taxCode: '',
    notes: '',
    outstandingDebt: 2_200_000,
    lastTransactionDate: '2026-03-05',
    createdAt: '2026-01-15T00:00:00Z',
    updatedAt: '2026-03-05T00:00:00Z',
  },
  {
    id: 'cnt_4',
    type: 'supplier',
    name: 'Nhà phân phối Thành Công',
    phone: '0911222333',
    email: 'thanhcong@supplier.vn',
    address: '300 Hai Bà Trưng, TP.HCM',
    taxCode: '9876543210',
    notes: 'Nhà cung cấp chính',
    outstandingDebt: -5_000_000,
    lastTransactionDate: '2026-03-11',
    createdAt: '2025-01-01T00:00:00Z',
    updatedAt: '2026-03-11T00:00:00Z',
  },
  {
    id: 'cnt_5',
    type: 'supplier',
    name: 'Công ty Vật tư Phú Lộc',
    phone: '0933444555',
    email: 'phuloc@supply.com',
    address: '12 Trần Phú, Hải Phòng',
    taxCode: '1122334455',
    notes: '',
    outstandingDebt: -2_800_000,
    lastTransactionDate: '2026-02-20',
    createdAt: '2025-03-01T00:00:00Z',
    updatedAt: '2026-02-20T00:00:00Z',
  },
]

const SEED_DEBTS: DebtEntry[] = [
  {
    id: 'debt_1',
    contactId: 'cnt_1',
    description: 'Hóa đơn bán hàng T1/2026',
    amount: 8_000_000,
    dueDate: '2026-02-15',
    invoiceRef: 'HD-2026-001',
    isPaid: false,
    createdAt: '2026-01-15T00:00:00Z',
  },
  {
    id: 'debt_2',
    contactId: 'cnt_1',
    description: 'Hóa đơn bán hàng T2/2026',
    amount: 7_000_000,
    dueDate: '2026-03-15',
    invoiceRef: 'HD-2026-015',
    isPaid: false,
    createdAt: '2026-02-15T00:00:00Z',
  },
  {
    id: 'debt_3',
    contactId: 'cnt_2',
    description: 'Đơn hàng tháng 3',
    amount: 8_500_000,
    dueDate: '2026-04-10',
    invoiceRef: 'HD-2026-028',
    isPaid: false,
    createdAt: '2026-03-10T00:00:00Z',
  },
  {
    id: 'debt_4',
    contactId: 'cnt_4',
    description: 'Nhập hàng T3/2026',
    amount: -5_000_000,
    dueDate: '2026-04-11',
    invoiceRef: 'PO-2026-012',
    isPaid: false,
    createdAt: '2026-03-11T00:00:00Z',
  },
]

interface CrmState {
  contacts: Contact[]
  debts: DebtEntry[]
  addContact: (data: ContactFormData) => void
  updateContact: (id: string, data: Partial<ContactFormData>) => void
  deleteContact: (id: string) => void
  addDebt: (data: DebtEntryFormData) => void
  markDebtPaid: (id: string) => void
  importContacts: (rows: ContactFormData[]) => void
}

export const useCrmStore = create<CrmState>()(
  persist(
    (set) => ({
      contacts: SEED_CONTACTS,
      debts: SEED_DEBTS,

      addContact: (data) => {
        const now = new Date().toISOString()
        set((s) => ({
          contacts: [
            { ...data, id: generateId('cnt'), createdAt: now, updatedAt: now },
            ...s.contacts,
          ],
        }))
      },

      updateContact: (id, data) => {
        set((s) => ({
          contacts: s.contacts.map((c) =>
            c.id === id ? { ...c, ...data, updatedAt: new Date().toISOString() } : c,
          ),
        }))
      },

      deleteContact: (id) => {
        set((s) => ({
          contacts: s.contacts.filter((c) => c.id !== id),
          debts: s.debts.filter((d) => d.contactId !== id),
        }))
      },

      addDebt: (data) => {
        const now = new Date().toISOString()
        const entry: DebtEntry = { ...data, id: generateId('debt'), createdAt: now }
        set((s) => {
          // update contact outstanding debt
          const contacts = s.contacts.map((c) =>
            c.id === data.contactId
              ? { ...c, outstandingDebt: c.outstandingDebt + data.amount, updatedAt: now }
              : c,
          )
          return { debts: [entry, ...s.debts], contacts }
        })
      },

      markDebtPaid: (id) => {
        set((s) => {
          const debt = s.debts.find((d) => d.id === id)
          if (!debt || debt.isPaid) return s
          const contacts = s.contacts.map((c) =>
            c.id === debt.contactId
              ? { ...c, outstandingDebt: c.outstandingDebt - debt.amount }
              : c,
          )
          return {
            debts: s.debts.map((d) => (d.id === id ? { ...d, isPaid: true } : d)),
            contacts,
          }
        })
      },

      importContacts: (rows) => {
        const now = new Date().toISOString()
        const newContacts: Contact[] = rows.map((r) => ({
          ...r,
          id: generateId('cnt'),
          createdAt: now,
          updatedAt: now,
        }))
        set((s) => ({ contacts: [...newContacts, ...s.contacts] }))
      },
    }),
    { name: 'vn-accounting-crm' },
  ),
)
