import { isRunBusy, usePlaylistRunStore } from '@/stores/playlist-run-store'
import { reloadPage } from './reload-page'
import { hasUnsavedWork } from './unsaved-work'

const STORAGE_KEY = 'melofuse.versionReloadAt'

export const VERSION_RELOAD_COOLDOWN_MS = 60_000

// Without sessionStorage the loop guard cannot work, so callers must not reload.
function reloadedRecently(now: number): boolean | null {
  try {
    const raw = sessionStorage.getItem(STORAGE_KEY)
    const elapsed = raw === null ? Number.NaN : now - Number(raw)
    return elapsed >= 0 && elapsed < VERSION_RELOAD_COOLDOWN_MS
  } catch {
    return null
  }
}

function rememberReload(now: number): boolean {
  try {
    sessionStorage.setItem(STORAGE_KEY, String(now))
    return true
  } catch {
    return false
  }
}

export function isVersionReloadSafe(): boolean {
  return (
    navigator.onLine &&
    !isRunBusy(usePlaylistRunStore.getState().run) &&
    !hasUnsavedWork()
  )
}

export function reloadForNewVersion(): boolean {
  if (!isVersionReloadSafe()) {
    return false
  }
  const now = Date.now()
  if (reloadedRecently(now) !== false || !rememberReload(now)) {
    return false
  }
  reloadPage()
  return true
}
