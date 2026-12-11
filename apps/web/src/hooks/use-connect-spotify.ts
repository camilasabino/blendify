import { useCallback } from 'react'
import { useLocation } from 'react-router-dom'
import { useAuth } from '@/hooks/use-auth'
import { useTerms } from '@/hooks/use-terms'
import { markAppReturnTarget } from '@/lib/app-return-target'
import { useTermsPromptStore } from '@/stores/terms-prompt-store'

export function useConnectSpotify(): () => void {
  const { login } = useAuth()
  const { accepted } = useTerms()
  const showTerms = useTermsPromptStore((s) => s.show)
  const { pathname } = useLocation()

  return useCallback(() => {
    if (!accepted) {
      showTerms()
      return
    }
    markAppReturnTarget(pathname)
    login()
  }, [accepted, login, pathname, showTerms])
}
