import { create } from 'zustand'

type TermsPromptState = {
  open: boolean
  show: () => void
  hide: () => void
}

export const useTermsPromptStore = create<TermsPromptState>((set) => ({
  open: false,
  show: () => set({ open: true }),
  hide: () => set({ open: false }),
}))
