import { create } from 'zustand'
import { persist } from 'zustand/middleware'
import type { Transaction, TransactionFormData } from '../types'

function generateId(): string {
  return `txn_${Date.now()}_${Math.random().toString(36).slice(2, 7)}`
}

interface TransactionState {
  transactions: Transaction[]
  addTransaction: (data: TransactionFormData) => void
  updateTransaction: (id: string, data: TransactionFormData) => void
  deleteTransaction: (id: string) => void
}

const SEED_TRANSACTIONS: Transaction[] = [
  {
    id: 'txn_seed_1',
    type: 'revenue',
    date: '2026-03-10',
    amount: 5000000,
    category: 'Bán hàng',
    description: 'Bán hàng tháng 3',
    reference: 'HD-001',
    createdAt: '2026-03-10T08:00:00Z',
    updatedAt: '2026-03-10T08:00:00Z',
  },
  {
    id: 'txn_seed_2',
    type: 'expense',
    date: '2026-03-11',
    amount: 1200000,
    category: 'Mua hàng hóa',
    description: 'Nhập hàng tháng 3',
    reference: 'PO-001',
    createdAt: '2026-03-11T09:00:00Z',
    updatedAt: '2026-03-11T09:00:00Z',
  },
  {
    id: 'txn_seed_3',
    type: 'expense',
    date: '2026-03-12',
    amount: 800000,
    category: 'Chi phí điện nước',
    description: 'Tiền điện tháng 3',
    createdAt: '2026-03-12T10:00:00Z',
    updatedAt: '2026-03-12T10:00:00Z',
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
    { name: 'vn-accounting-transactions' },
  ),
)
