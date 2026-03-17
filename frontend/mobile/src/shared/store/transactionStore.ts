/**
 * Shared Zustand transaction store for React Native.
 * Uses AsyncStorage for persistence (mirrors web app's localStorage persist).
 * In a monorepo this would be the canonical implementation imported by both
 * web (with localStorage adapter) and mobile (with AsyncStorage adapter).
 */
import { create } from 'zustand'
import { persist, createJSONStorage } from 'zustand/middleware'
import AsyncStorage from '@react-native-async-storage/async-storage'

export type TransactionType = 'revenue' | 'expense'

export interface Transaction {
  id: string
  type: TransactionType
  date: string
  amount: number
  category: string
  description: string
  reference?: string
  paymentMethod?: 'cash' | 'bank_transfer' | 'card' | 'other'
  createdAt: string
  updatedAt: string
}

export type TransactionFormData = Omit<Transaction, 'id' | 'createdAt' | 'updatedAt'>

interface TransactionState {
  transactions: Transaction[]
  addTransaction: (data: TransactionFormData) => void
  updateTransaction: (id: string, data: TransactionFormData) => void
  deleteTransaction: (id: string) => void
}

function generateId(): string {
  return `txn_${Date.now()}_${Math.random().toString(36).slice(2, 7)}`
}

const SEED_TRANSACTIONS: Transaction[] = [
  {
    id: 'txn_seed_1',
    type: 'revenue',
    date: '2026-03-10',
    amount: 5_000_000,
    category: 'Bán hàng',
    description: 'Bán hàng tháng 3',
    reference: 'HD-001',
    paymentMethod: 'bank_transfer',
    createdAt: '2026-03-10T08:00:00Z',
    updatedAt: '2026-03-10T08:00:00Z',
  },
  {
    id: 'txn_seed_2',
    type: 'expense',
    date: '2026-03-11',
    amount: 1_200_000,
    category: 'Mua hàng hóa',
    description: 'Nhập hàng tháng 3',
    reference: 'PO-001',
    paymentMethod: 'cash',
    createdAt: '2026-03-11T09:00:00Z',
    updatedAt: '2026-03-11T09:00:00Z',
  },
  {
    id: 'txn_seed_3',
    type: 'expense',
    date: '2026-03-12',
    amount: 800_000,
    category: 'Chi phí điện nước',
    description: 'Tiền điện tháng 3',
    paymentMethod: 'bank_transfer',
    createdAt: '2026-03-12T10:00:00Z',
    updatedAt: '2026-03-12T10:00:00Z',
  },
  {
    id: 'txn_seed_4',
    type: 'revenue',
    date: '2026-03-14',
    amount: 12_500_000,
    category: 'Dịch vụ',
    description: 'Dịch vụ tư vấn tháng 3',
    paymentMethod: 'bank_transfer',
    createdAt: '2026-03-14T11:00:00Z',
    updatedAt: '2026-03-14T11:00:00Z',
  },
  {
    id: 'txn_seed_5',
    type: 'expense',
    date: '2026-03-15',
    amount: 3_500_000,
    category: 'Chi phí nhân sự',
    description: 'Lương nhân viên bán thời gian',
    paymentMethod: 'bank_transfer',
    createdAt: '2026-03-15T09:00:00Z',
    updatedAt: '2026-03-15T09:00:00Z',
  },
]

export const useTransactionStore = create<TransactionState>()(
  persist(
    (set) => ({
      transactions: SEED_TRANSACTIONS,

      addTransaction: (data) => {
        const now = new Date().toISOString()
        const newTxn: Transaction = {
          ...data,
          id: generateId(),
          createdAt: now,
          updatedAt: now,
        }
        set((state) => ({ transactions: [newTxn, ...state.transactions] }))
      },

      updateTransaction: (id, data) => {
        set((state) => ({
          transactions: state.transactions.map((t) =>
            t.id === id ? { ...t, ...data, updatedAt: new Date().toISOString() } : t,
          ),
        }))
      },

      deleteTransaction: (id) => {
        set((state) => ({
          transactions: state.transactions.filter((t) => t.id !== id),
        }))
      },
    }),
    {
      name: 'transaction-store',
      storage: createJSONStorage(() => AsyncStorage),
    },
  ),
)

export const REVENUE_CATEGORIES = ['Bán hàng', 'Dịch vụ', 'Thu khác', 'Hoàn tiền']

export const EXPENSE_CATEGORIES = [
  'Mua hàng hóa',
  'Chi phí vận hành',
  'Chi phí nhân sự',
  'Chi phí thuê mặt bằng',
  'Chi phí điện nước',
  'Chi phí vận chuyển',
  'Chi phí marketing',
  'Chi phí khác',
]
