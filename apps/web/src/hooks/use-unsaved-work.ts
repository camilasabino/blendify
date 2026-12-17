import { useLayoutEffect } from 'react'
import { registerUnsavedWork } from '@/lib/runtime-recovery/unsaved-work'

export function useUnsavedWork(active: boolean) {
  useLayoutEffect(() => {
    if (!active) {
      return
    }
    return registerUnsavedWork()
  }, [active])
}
