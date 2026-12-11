import { create } from 'zustand'
import type { User } from '@/lib/api'

type AuthState = {
  user: User | null
  spotifyAccess: boolean | null
  reconnectRequired: boolean
  isLoading: boolean
  isInitialized: boolean
  setSession: (
    user: User | null,
    spotifyAccess: boolean | null,
    reconnectRequired?: boolean,
  ) => void
  setLoading: (isLoading: boolean) => void
  setInitialized: (isInitialized: boolean) => void
}

export const useAuthStore = create<AuthState>((set) => ({
  user: null,
  spotifyAccess: null,
  reconnectRequired: false,
  isLoading: true,
  isInitialized: false,
  setSession: (user, spotifyAccess, reconnectRequired = false) =>
    set({ user, spotifyAccess, reconnectRequired }),
  setLoading: (isLoading) => set({ isLoading }),
  setInitialized: (isInitialized) => set({ isInitialized }),
}))
