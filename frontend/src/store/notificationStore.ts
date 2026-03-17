import { create } from 'zustand'
import { persist } from 'zustand/middleware'

export type NotificationType =
  | 'tax_deadline'
  | 'low_stock'
  | 'overdue_debt'
  | 'bank_reconcile'
  | 'system'
  | 'payroll'

export interface AppNotification {
  id: string
  type: NotificationType
  title: string
  message: string
  isRead: boolean
  createdAt: string
  linkTo?: string
}

export interface AlertPreference {
  type: NotificationType
  label: string
  enabled: boolean
  advanceDays: number
}

interface NotificationState {
  notifications: AppNotification[]
  preferences: AlertPreference[]
  pushPermission: 'default' | 'granted' | 'denied'
  markRead: (id: string) => void
  markAllRead: () => void
  clearAll: () => void
  addNotification: (n: Omit<AppNotification, 'id' | 'createdAt' | 'isRead'>) => void
  updatePreference: (type: NotificationType, updates: Partial<AlertPreference>) => void
  setPushPermission: (p: 'default' | 'granted' | 'denied') => void
}

const DEFAULT_PREFERENCES: AlertPreference[] = [
  { type: 'tax_deadline', label: 'Nhắc nộp thuế', enabled: true, advanceDays: 7 },
  { type: 'low_stock', label: 'Cảnh báo tồn kho thấp', enabled: true, advanceDays: 0 },
  { type: 'overdue_debt', label: 'Công nợ quá hạn', enabled: true, advanceDays: 3 },
  { type: 'bank_reconcile', label: 'Đối soát ngân hàng chờ duyệt', enabled: true, advanceDays: 0 },
  { type: 'payroll', label: 'Nhắc tính lương', enabled: false, advanceDays: 5 },
  { type: 'system', label: 'Thông báo hệ thống', enabled: true, advanceDays: 0 },
]

const SEED_NOTIFICATIONS: AppNotification[] = [
  {
    id: 'notif_1',
    type: 'tax_deadline',
    title: 'Sắp đến hạn nộp thuế khoán',
    message: 'Thuế khoán tháng 3/2026 đến hạn nộp vào ngày 20/03/2026. Còn 3 ngày.',
    isRead: false,
    createdAt: '2026-03-17T06:00:00Z',
    linkTo: '/reports',
  },
  {
    id: 'notif_2',
    type: 'overdue_debt',
    title: 'Công nợ quá hạn',
    message: 'Công ty TNHH ABC còn khoản nợ 8.000.000 ₫ đã quá hạn 30 ngày.',
    isRead: false,
    createdAt: '2026-03-17T07:00:00Z',
    linkTo: '/crm',
  },
  {
    id: 'notif_3',
    type: 'low_stock',
    title: 'Tồn kho thấp',
    message: 'Sản phẩm "Cà phê Arabica 500g" chỉ còn 2 đơn vị trong kho.',
    isRead: false,
    createdAt: '2026-03-16T09:00:00Z',
    linkTo: '/inventory',
  },
  {
    id: 'notif_4',
    type: 'bank_reconcile',
    title: 'Đối soát ngân hàng chờ duyệt',
    message: '3 giao dịch đã được tự động khớp và đang chờ bạn duyệt.',
    isRead: true,
    createdAt: '2026-03-16T08:00:00Z',
    linkTo: '/banking',
  },
  {
    id: 'notif_5',
    type: 'system',
    title: 'Chào mừng đến VN Accounting',
    message: 'Cảm ơn bạn đã sử dụng VN Accounting. Hãy hoàn thiện hồ sơ doanh nghiệp để bắt đầu.',
    isRead: true,
    createdAt: '2026-03-15T00:00:00Z',
    linkTo: '/settings',
  },
]

function generateId() {
  return `notif_${Date.now()}_${Math.random().toString(36).slice(2, 6)}`
}

export const useNotificationStore = create<NotificationState>()(
  persist(
    (set) => ({
      notifications: SEED_NOTIFICATIONS,
      preferences: DEFAULT_PREFERENCES,
      pushPermission: 'default',

      markRead: (id) =>
        set((s) => ({
          notifications: s.notifications.map((n) =>
            n.id === id ? { ...n, isRead: true } : n,
          ),
        })),

      markAllRead: () =>
        set((s) => ({
          notifications: s.notifications.map((n) => ({ ...n, isRead: true })),
        })),

      clearAll: () => set({ notifications: [] }),

      addNotification: (n) => {
        const notif: AppNotification = {
          ...n,
          id: generateId(),
          isRead: false,
          createdAt: new Date().toISOString(),
        }
        set((s) => ({ notifications: [notif, ...s.notifications] }))
      },

      updatePreference: (type, updates) =>
        set((s) => ({
          preferences: s.preferences.map((p) =>
            p.type === type ? { ...p, ...updates } : p,
          ),
        })),

      setPushPermission: (p) => set({ pushPermission: p }),
    }),
    { name: 'vn-accounting-notifications' },
  ),
)
