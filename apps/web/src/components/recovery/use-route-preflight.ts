import { useEffect, useRef, useState } from 'react'
import type { Blocker } from 'react-router-dom'
import { verifyRoutesLoadable } from '@/lib/runtime-recovery/route-preflight'

export function useRoutePreflight(blocker: Blocker, enabled: boolean): boolean {
  const [unreachable, setUnreachable] = useState(false)
  const latest = useRef(blocker)
  latest.current = blocker
  const blocked = blocker.state === 'blocked'

  useEffect(() => {
    if (!blocked || !enabled) {
      setUnreachable(false)
      return
    }
    let cancelled = false
    void verifyRoutesLoadable().then((loadable) => {
      if (cancelled) {
        return
      }
      if (loadable) {
        latest.current.proceed?.()
      } else {
        setUnreachable(true)
      }
    })
    return () => {
      cancelled = true
    }
  }, [blocked, enabled])

  return unreachable
}
