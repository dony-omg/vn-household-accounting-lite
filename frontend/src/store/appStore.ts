import { create } from 'zustand'
import { persist } from 'zustand/middleware'

type Language = 'vi' | 'en'
type Theme = 'light' | 'dark'

interface AppState {
  language: Language
  theme: Theme
  setLanguage: (language: Language) => void
  setTheme: (theme: Theme) => void
}

export const useAppStore = create<AppState>()(
  persist(
    (set) => ({
      language: 'vi',
      theme: 'light',
      setLanguage: (language) => set({ language }),
      setTheme: (theme) => set({ theme }),
    }),
    {
      name: 'vn-accounting-app',
    },
  ),
)
