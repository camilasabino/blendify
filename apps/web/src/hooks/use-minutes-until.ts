import { useEffect, useState } from 'react'
import { onPageResume } from '@/lib/page-resume'

const MINUTE_MS = 60_000

function minutesBetween(now: number, deadline: number): number {
  return Math.max(0, Math.ceil((deadline - now) / MINUTE_MS))
}

export function useMinutesUntil(isoDate: string): number | null {
  const deadline = Date.parse(isoDate)
  const [now, setNow] = useState(() => Date.now())

  useEffect(() => {
    if (!Number.isFinite(deadline)) {
      return
    }
    let timer: number | undefined
    function refresh(): void {
      window.clearTimeout(timer)
      const current = Date.now()
      setNow(current)
      const minutes = minutesBetween(current, deadline)
      if (minutes > 0) {
        timer = window.setTimeout(
          refresh,
          deadline - current - (minutes - 1) * MINUTE_MS,
        )
      }
    }

    refresh()
    const unsubscribe = onPageResume(refresh)
    return () => {
      window.clearTimeout(timer)
      unsubscribe()
    }
  }, [deadline])

  return Number.isFinite(deadline) ? minutesBetween(now, deadline) : null
}
