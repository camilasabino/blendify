import { create } from 'zustand'
import type { User } from '@/lib/api'

type AuthState = {
  user: User | null
  spotifyAccess: boolean | null
  isLoading: boolean
  isInitialized: boolean
  setSession: (user: User | null, spotifyAccess: boolean | null) => void
  setLoading: (isLoading: boolean) => void
  setInitialized: (isInitialized: boolean) => void
}

export const useAuthStore = create<AuthState>((set) => ({
  user: null,
  spotifyAccess: null,
  isLoading: true,
  isInitialized: false,
  setSession: (user, spotifyAccess) => set({ user, spotifyAccess }),
  setLoading: (isLoading) => set({ isLoading }),
  setInitialized: (isInitialized) => set({ isInitialized }),
}))
