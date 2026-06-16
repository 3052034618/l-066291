import { create } from 'zustand'
import type { Voyage, Hold } from '../types'

interface AppState {
  currentVoyage: Voyage | null
  currentHold: Hold | null
  setCurrentVoyage: (voyage: Voyage | null) => void
  setCurrentHold: (hold: Hold | null) => void
  isOnline: boolean
  setOnline: (online: boolean) => void
  pendingSyncCount: number
  setPendingSyncCount: (count: number) => void
}

export const useAppStore = create<AppState>((set) => ({
  currentVoyage: null,
  currentHold: null,
  setCurrentVoyage: (voyage) => set({ currentVoyage: voyage, currentHold: null }),
  setCurrentHold: (hold) => set({ currentHold: hold }),
  isOnline: true,
  setOnline: (online) => set({ isOnline: online }),
  pendingSyncCount: 0,
  setPendingSyncCount: (count) => set({ pendingSyncCount: count }),
}))
