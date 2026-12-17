import { useEffect } from 'react'
import { useUnsavedWork } from '@/hooks/use-unsaved-work'

export function useUnloadWarning(active: boolean) {
  useUnsavedWork(active)

  useEffect(() => {
    if (!active) {
      return
    }
    const warn = (event: BeforeUnloadEvent) => {
      event.preventDefault()
      event.returnValue = true
    }
    window.addEventListener('beforeunload', warn)
    return () => window.removeEventListener('beforeunload', warn)
  }, [active])
}
