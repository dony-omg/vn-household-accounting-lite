import { create } from 'zustand'
import { persist } from 'zustand/middleware'

export type LocationStatus = 'active' | 'inactive'

export interface Location {
  id: string
  name: string
  address: string
  phone: string
  managerName: string
  status: LocationStatus
  createdAt: string
}

export interface TransferItem {
  inventoryItemId: string
  itemName: string
  quantity: number
}

export interface InterBranchTransfer {
  id: string
  fromLocationId: string
  toLocationId: string
  items: TransferItem[]
  note: string
  status: 'pending' | 'completed'
  createdAt: string
}

interface LocationState {
  locations: Location[]
  transfers: InterBranchTransfer[]
  activeLocationId: string | null
  setActiveLocation: (id: string | null) => void
  addLocation: (data: Omit<Location, 'id' | 'createdAt'>) => void
  updateLocation: (id: string, data: Partial<Omit<Location, 'id' | 'createdAt'>>) => void
  deactivateLocation: (id: string) => void
  addTransfer: (data: Omit<InterBranchTransfer, 'id' | 'createdAt'>) => void
  completeTransfer: (id: string) => void
}

const SEED_LOCATIONS: Location[] = [
  {
    id: 'loc_1',
    name: 'Chi nhánh Hà Nội',
    address: '123 Phố Huế, Hai Bà Trưng, Hà Nội',
    phone: '024 1234 5678',
    managerName: 'Nguyễn Văn An',
    status: 'active',
    createdAt: '2024-01-01T00:00:00Z',
  },
  {
    id: 'loc_2',
    name: 'Chi nhánh TP.HCM',
    address: '456 Nguyễn Trãi, Q1, TP.HCM',
    phone: '028 8765 4321',
    managerName: 'Trần Thị Bình',
    status: 'active',
    createdAt: '2024-03-01T00:00:00Z',
  },
  {
    id: 'loc_3',
    name: 'Chi nhánh Đà Nẵng',
    address: '789 Lê Duẩn, Hải Châu, Đà Nẵng',
    phone: '0236 111 2222',
    managerName: 'Lê Minh Cường',
    status: 'active',
    createdAt: '2025-01-01T00:00:00Z',
  },
]

function generateId(prefix: string) {
  return `${prefix}_${Date.now()}_${Math.random().toString(36).slice(2, 6)}`
}

export const useLocationStore = create<LocationState>()(
  persist(
    (set) => ({
      locations: SEED_LOCATIONS,
      transfers: [],
      activeLocationId: null,

      setActiveLocation: (id) => set({ activeLocationId: id }),

      addLocation: (data) => {
        set((s) => ({
          locations: [
            { ...data, id: generateId('loc'), createdAt: new Date().toISOString() },
            ...s.locations,
          ],
        }))
      },

      updateLocation: (id, data) => {
        set((s) => ({
          locations: s.locations.map((l) => (l.id === id ? { ...l, ...data } : l)),
        }))
      },

      deactivateLocation: (id) => {
        set((s) => ({
          locations: s.locations.map((l) =>
            l.id === id ? { ...l, status: 'inactive' as LocationStatus } : l,
          ),
        }))
      },

      addTransfer: (data) => {
        set((s) => ({
          transfers: [
            { ...data, id: generateId('txfr'), createdAt: new Date().toISOString() },
            ...s.transfers,
          ],
        }))
      },

      completeTransfer: (id) => {
        set((s) => ({
          transfers: s.transfers.map((t) =>
            t.id === id ? { ...t, status: 'completed' as const } : t,
          ),
        }))
      },
    }),
    { name: 'vn-accounting-locations' },
  ),
)
