import { useLayoutEffect, useRef, useState } from 'react'
import { reloadForNewVersion } from '@/lib/runtime-recovery/version-reload'

export function useVersionReload(enabled: boolean): boolean {
  const [reloading, setReloading] = useState(false)
  const attempted = useRef(false)

  useLayoutEffect(() => {
    if (!enabled || attempted.current) {
      return
    }
    attempted.current = true
    setReloading(reloadForNewVersion())
  }, [enabled])

  return reloading
}
