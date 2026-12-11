import { useCallback } from 'react'
import { TERMS_VERSION } from '@blendify/contracts'
import { api } from '@/lib/api'
import { useAuthStore } from '@/stores/auth-store'

export function useTerms() {
  const terms = useAuthStore((s) => s.terms)

  const accept = useCallback(async () => {
    const version = useAuthStore.getState().terms?.version ?? TERMS_VERSION
    useAuthStore.getState().setTerms(await api.acceptTerms(version))
  }, [])

  return { accepted: terms?.accepted === true, version: terms?.version ?? TERMS_VERSION, accept }
}
