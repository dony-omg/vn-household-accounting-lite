import { create } from 'zustand'
import { persist } from 'zustand/middleware'
import type { InventoryItem, InventoryFormData } from '../types'

function generateId(): string {
  return `inv_${Date.now()}_${Math.random().toString(36).slice(2, 7)}`
}

interface InventoryState {
  items: InventoryItem[]
  addItem: (data: InventoryFormData) => void
  updateItem: (id: string, data: InventoryFormData) => void
  deleteItem: (id: string) => void
}

const SEED_ITEMS: InventoryItem[] = [
  {
    id: 'inv_seed_1',
    name: 'Áo sơ mi nam',
    sku: 'ASM-001',
    unit: 'cái',
    quantity: 50,
    costPrice: 150000,
    sellPrice: 250000,
    category: 'Hàng hóa',
    description: 'Áo sơ mi nam dài tay',
    createdAt: '2026-03-01T08:00:00Z',
    updatedAt: '2026-03-01T08:00:00Z',
  },
  {
    id: 'inv_seed_2',
    name: 'Quần jean nữ',
    sku: 'QJN-001',
    unit: 'cái',
    quantity: 30,
    costPrice: 200000,
    sellPrice: 350000,
    category: 'Hàng hóa',
    createdAt: '2026-03-01T08:00:00Z',
    updatedAt: '2026-03-01T08:00:00Z',
  },
  {
    id: 'inv_seed_3',
    name: 'Túi đựng hàng',
    sku: 'TDH-001',
    unit: 'gói',
    quantity: 200,
    costPrice: 5000,
    sellPrice: 8000,
    category: 'Công cụ dụng cụ',
    description: 'Túi nilon đựng hàng',
    createdAt: '2026-03-01T08:00:00Z',
    updatedAt: '2026-03-01T08:00:00Z',
  },
]

export const useInventoryStore = create<InventoryState>()(
  persist(
    (set) => ({
      items: SEED_ITEMS,

      addItem: (data) => {
        const now = new Date().toISOString()
        const newItem: InventoryItem = {
          ...data,
          id: generateId(),
          createdAt: now,
          updatedAt: now,
        }
        set((state) => ({ items: [newItem, ...state.items] }))
      },

      updateItem: (id, data) => {
        set((state) => ({
          items: state.items.map((item) =>
            item.id === id ? { ...item, ...data, updatedAt: new Date().toISOString() } : item,
          ),
        }))
      },

      deleteItem: (id) => {
        set((state) => ({
          items: state.items.filter((item) => item.id !== id),
        }))
      },
    }),
    { name: 'vn-accounting-inventory' },
  ),
)
