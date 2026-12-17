import { create } from 'zustand'
import type { TermsStatus, User } from '@/lib/api'

type AuthState = {
  user: User | null
  spotifyAccess: boolean | null
  reconnectRequired: boolean
  terms: TermsStatus | null
  isLoading: boolean
  isInitialized: boolean
  sessionUnreachable: boolean
  setSession: (
    user: User | null,
    spotifyAccess: boolean | null,
    reconnectRequired?: boolean,
    terms?: TermsStatus | null,
  ) => void
  setTerms: (terms: TermsStatus) => void
  setLoading: (isLoading: boolean) => void
  setInitialized: (isInitialized: boolean) => void
  setSessionUnreachable: (sessionUnreachable: boolean) => void
}

export const useAuthStore = create<AuthState>((set) => ({
  user: null,
  spotifyAccess: null,
  reconnectRequired: false,
  terms: null,
  isLoading: true,
  isInitialized: false,
  sessionUnreachable: false,
  setSession: (user, spotifyAccess, reconnectRequired = false, terms = null) =>
    set({ user, spotifyAccess, reconnectRequired, terms }),
  setTerms: (terms) => set({ terms }),
  setLoading: (isLoading) => set({ isLoading }),
  setInitialized: (isInitialized) => set({ isInitialized }),
  setSessionUnreachable: (sessionUnreachable) => set({ sessionUnreachable }),
}))
