import { create } from 'zustand'
import { persist } from 'zustand/middleware'

export type BankStatus = 'connected' | 'error' | 'syncing'

export interface BankAccount {
  id: string
  bankName: string
  accountNumber: string
  accountHolder: string
  balance: number // VND
  currency: 'VND'
  status: BankStatus
  lastSyncAt: string | null
  createdAt: string
}

export type MatchStatus = 'matched' | 'unmatched' | 'approved' | 'ignored'

export interface ReconciliationItem {
  id: string
  bankAccountId: string
  statementDate: string
  statementDesc: string
  statementAmount: number
  statementType: 'credit' | 'debit'
  matchedTransactionId: string | null
  matchedTransactionDesc: string | null
  confidence: number // 0-100
  status: MatchStatus
  category: string | null
  importedAt: string
}

interface BankState {
  accounts: BankAccount[]
  reconciliationItems: ReconciliationItem[]
  addAccount: (data: Omit<BankAccount, 'id' | 'createdAt' | 'lastSyncAt'>) => void
  removeAccount: (id: string) => void
  updateAccountBalance: (id: string, balance: number) => void
  approveItem: (id: string) => void
  approveAll: (bankAccountId?: string) => void
  ignoreItem: (id: string) => void
  categorizeItem: (id: string, category: string, transactionId?: string) => void
  importStatementRows: (bankAccountId: string, rows: Omit<ReconciliationItem, 'id' | 'importedAt' | 'bankAccountId'>[]) => void
}

const SEED_ACCOUNTS: BankAccount[] = [
  {
    id: 'bank_1',
    bankName: 'Vietcombank',
    accountNumber: '1234567890',
    accountHolder: 'NGUYEN VAN A',
    balance: 45_000_000,
    currency: 'VND',
    status: 'connected',
    lastSyncAt: '2026-03-17T01:00:00Z',
    createdAt: '2026-01-01T00:00:00Z',
  },
  {
    id: 'bank_2',
    bankName: 'Techcombank',
    accountNumber: '9876543210',
    accountHolder: 'NGUYEN VAN A',
    balance: 12_500_000,
    currency: 'VND',
    status: 'connected',
    lastSyncAt: '2026-03-17T00:30:00Z',
    createdAt: '2026-02-01T00:00:00Z',
  },
]

const SEED_RECON: ReconciliationItem[] = [
  {
    id: 'recon_1',
    bankAccountId: 'bank_1',
    statementDate: '2026-03-10',
    statementDesc: 'THANH TOAN TU KHACH HANG A - HD-001',
    statementAmount: 5_000_000,
    statementType: 'credit',
    matchedTransactionId: 'txn_seed_1',
    matchedTransactionDesc: 'Bán hàng tháng 3',
    confidence: 95,
    status: 'matched',
    category: 'Bán hàng',
    importedAt: '2026-03-17T01:00:00Z',
  },
  {
    id: 'recon_2',
    bankAccountId: 'bank_1',
    statementDate: '2026-03-11',
    statementDesc: 'CHUYEN TIEN NHAP HANG PO-001',
    statementAmount: 1_200_000,
    statementType: 'debit',
    matchedTransactionId: 'txn_seed_2',
    matchedTransactionDesc: 'Nhập hàng tháng 3',
    confidence: 88,
    status: 'matched',
    category: 'Mua hàng hóa',
    importedAt: '2026-03-17T01:00:00Z',
  },
  {
    id: 'recon_3',
    bankAccountId: 'bank_1',
    statementDate: '2026-03-12',
    statementDesc: 'TIEN DIEN EVN HANOI',
    statementAmount: 800_000,
    statementType: 'debit',
    matchedTransactionId: 'txn_seed_3',
    matchedTransactionDesc: 'Tiền điện tháng 3',
    confidence: 92,
    status: 'matched',
    category: 'Chi phí điện nước',
    importedAt: '2026-03-17T01:00:00Z',
  },
  {
    id: 'recon_4',
    bankAccountId: 'bank_1',
    statementDate: '2026-03-15',
    statementDesc: 'CHUYEN KHOAN NG XYZ',
    statementAmount: 3_200_000,
    statementType: 'credit',
    matchedTransactionId: null,
    matchedTransactionDesc: null,
    confidence: 0,
    status: 'unmatched',
    category: null,
    importedAt: '2026-03-17T01:00:00Z',
  },
  {
    id: 'recon_5',
    bankAccountId: 'bank_1',
    statementDate: '2026-03-16',
    statementDesc: 'PHI DICH VU NGAN HANG T3/2026',
    statementAmount: 22_000,
    statementType: 'debit',
    matchedTransactionId: null,
    matchedTransactionDesc: null,
    confidence: 0,
    status: 'unmatched',
    category: null,
    importedAt: '2026-03-17T01:00:00Z',
  },
]

function generateId() {
  return `recon_${Date.now()}_${Math.random().toString(36).slice(2, 7)}`
}

export const useBankStore = create<BankState>()(
  persist(
    (set) => ({
      accounts: SEED_ACCOUNTS,
      reconciliationItems: SEED_RECON,

      addAccount: (data) => {
        const account: BankAccount = {
          ...data,
          id: `bank_${Date.now()}`,
          lastSyncAt: null,
          createdAt: new Date().toISOString(),
        }
        set((s) => ({ accounts: [...s.accounts, account] }))
      },

      removeAccount: (id) => {
        set((s) => ({
          accounts: s.accounts.filter((a) => a.id !== id),
          reconciliationItems: s.reconciliationItems.filter((r) => r.bankAccountId !== id),
        }))
      },

      updateAccountBalance: (id, balance) => {
        set((s) => ({
          accounts: s.accounts.map((a) =>
            a.id === id ? { ...a, balance, lastSyncAt: new Date().toISOString() } : a,
          ),
        }))
      },

      approveItem: (id) => {
        set((s) => ({
          reconciliationItems: s.reconciliationItems.map((r) =>
            r.id === id ? { ...r, status: 'approved' } : r,
          ),
        }))
      },

      approveAll: (bankAccountId) => {
        set((s) => ({
          reconciliationItems: s.reconciliationItems.map((r) => {
            if (r.status !== 'matched') return r
            if (bankAccountId && r.bankAccountId !== bankAccountId) return r
            return { ...r, status: 'approved' }
          }),
        }))
      },

      ignoreItem: (id) => {
        set((s) => ({
          reconciliationItems: s.reconciliationItems.map((r) =>
            r.id === id ? { ...r, status: 'ignored' } : r,
          ),
        }))
      },

      categorizeItem: (id, category, transactionId) => {
        set((s) => ({
          reconciliationItems: s.reconciliationItems.map((r) =>
            r.id === id
              ? {
                  ...r,
                  category,
                  status: 'matched',
                  confidence: 100,
                  ...(transactionId ? { matchedTransactionId: transactionId } : {}),
                }
              : r,
          ),
        }))
      },

      importStatementRows: (bankAccountId, rows) => {
        const now = new Date().toISOString()
        const items: ReconciliationItem[] = rows.map((r) => ({
          ...r,
          id: generateId(),
          bankAccountId,
          importedAt: now,
        }))
        set((s) => ({
          reconciliationItems: [...s.reconciliationItems, ...items],
        }))
      },
    }),
    { name: 'vn-accounting-bank' },
  ),
)
