import { isAiCreationEnabled } from '@/lib/ai-creation'
import { AI_PATH, DISCOVER_PATH, MIX_PATH } from '@/lib/app-routes'

const STORAGE_KEY = 'melofuse.appReturnTo'
const RETURN_TARGET_TTL_MS = 15 * 60_000

const RETURN_TARGETS = [MIX_PATH, DISCOVER_PATH, AI_PATH] as const

export type AppReturnTarget = (typeof RETURN_TARGETS)[number]

function isAllowedTarget(value: unknown): value is AppReturnTarget {
  if (
    typeof value !== 'string' ||
    !(RETURN_TARGETS as readonly string[]).includes(value)
  ) {
    return false
  }
  return value !== AI_PATH || isAiCreationEnabled()
}

export function markAppReturnTarget(
  path: string,
  now: number = Date.now(),
): void {
  try {
    if (!isAllowedTarget(path)) {
      sessionStorage.removeItem(STORAGE_KEY)
      return
    }
    sessionStorage.setItem(
      STORAGE_KEY,
      JSON.stringify({ target: path, markedAt: now }),
    )
  } catch {
    return
  }
}

export function clearAppReturnTarget(): void {
  try {
    sessionStorage.removeItem(STORAGE_KEY)
  } catch {
    return
  }
}

export function consumeAppReturnTarget(
  now: number = Date.now(),
): AppReturnTarget | null {
  try {
    const raw = sessionStorage.getItem(STORAGE_KEY)
    sessionStorage.removeItem(STORAGE_KEY)
    if (!raw) {
      return null
    }

    const parsed: unknown = JSON.parse(raw)
    if (typeof parsed !== 'object' || parsed === null) {
      return null
    }
    if (!('target' in parsed) || !('markedAt' in parsed)) {
      return null
    }

    const { target, markedAt } = parsed
    if (!isAllowedTarget(target) || typeof markedAt !== 'number') {
      return null
    }

    const age = now - markedAt
    return age >= 0 && age <= RETURN_TARGET_TTL_MS ? target : null
  } catch {
    return null
  }
}
