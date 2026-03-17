import { create } from 'zustand'
import { persist } from 'zustand/middleware'
import type {
  BusinessProfile,
  CategoryConfig,
  SettingsAuditEntry,
} from '../types'
import { REVENUE_CATEGORIES, EXPENSE_CATEGORIES } from '../types'

function generateId(): string {
  return `audit_${Date.now()}_${Math.random().toString(36).slice(2, 7)}`
}

interface BusinessState {
  profile: BusinessProfile | null
  categories: CategoryConfig
  auditLog: SettingsAuditEntry[]

  setProfile: (profile: BusinessProfile) => void
  updateProfile: (updates: Partial<BusinessProfile>, changedFields?: Record<string, string>) => void

  addRevenueCategory: (cat: string) => void
  removeRevenueCategory: (cat: string) => void
  addExpenseCategory: (cat: string) => void
  removeExpenseCategory: (cat: string) => void
}

export const useBusinessStore = create<BusinessState>()(
  persist(
    (set, get) => ({
      profile: null,
      categories: {
        revenueCategories: [...REVENUE_CATEGORIES],
        expenseCategories: [...EXPENSE_CATEGORIES],
      },
      auditLog: [],

      setProfile: (profile) => {
        set({ profile })
      },

      updateProfile: (updates, changedFields = {}) => {
        const now = new Date().toISOString()
        const currentProfile = get().profile

        const newEntries: SettingsAuditEntry[] = Object.entries(changedFields).map(
          ([field, oldValue]) => ({
            id: generateId(),
            timestamp: now,
            field,
            oldValue,
            newValue: String((updates as Record<string, unknown>)[field] ?? ''),
          }),
        )

        set((state) => ({
          profile: currentProfile ? { ...currentProfile, ...updates } : null,
          auditLog: [...newEntries, ...state.auditLog].slice(0, 200), // keep last 200 entries
        }))
      },

      addRevenueCategory: (cat) => {
        set((state) => ({
          categories: {
            ...state.categories,
            revenueCategories: [...state.categories.revenueCategories, cat],
          },
          auditLog: [
            {
              id: generateId(),
              timestamp: new Date().toISOString(),
              field: 'revenueCategories',
              oldValue: '',
              newValue: cat,
            },
            ...state.auditLog,
          ].slice(0, 200),
        }))
      },

      removeRevenueCategory: (cat) => {
        set((state) => ({
          categories: {
            ...state.categories,
            revenueCategories: state.categories.revenueCategories.filter((c) => c !== cat),
          },
          auditLog: [
            {
              id: generateId(),
              timestamp: new Date().toISOString(),
              field: 'revenueCategories',
              oldValue: cat,
              newValue: '',
            },
            ...state.auditLog,
          ].slice(0, 200),
        }))
      },

      addExpenseCategory: (cat) => {
        set((state) => ({
          categories: {
            ...state.categories,
            expenseCategories: [...state.categories.expenseCategories, cat],
          },
          auditLog: [
            {
              id: generateId(),
              timestamp: new Date().toISOString(),
              field: 'expenseCategories',
              oldValue: '',
              newValue: cat,
            },
            ...state.auditLog,
          ].slice(0, 200),
        }))
      },

      removeExpenseCategory: (cat) => {
        set((state) => ({
          categories: {
            ...state.categories,
            expenseCategories: state.categories.expenseCategories.filter((c) => c !== cat),
          },
          auditLog: [
            {
              id: generateId(),
              timestamp: new Date().toISOString(),
              field: 'expenseCategories',
              oldValue: cat,
              newValue: '',
            },
            ...state.auditLog,
          ].slice(0, 200),
        }))
      },
    }),
    { name: 'vn-accounting-business' },
  ),
)
