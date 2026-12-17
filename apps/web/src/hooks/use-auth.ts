import { useCallback, useEffect } from 'react'
import { api, ApiError, onSessionAccessChanged, type TermsStatus } from '@/lib/api'
import { useAuthStore } from '@/stores/auth-store'

type SessionProbe = 'authenticated' | 'anonymous' | 'unreachable'

const RETRY_DELAYS_MS = [0, 500, 1200, 2500, 4000]

let inFlightRefresh: Promise<void> | null = null
let needsRetry = false

function sleep(ms: number): Promise<void> {
  return new Promise((resolve) => {
    window.setTimeout(resolve, ms)
  })
}

async function probeSession(): Promise<{
  status: SessionProbe
  user: Awaited<ReturnType<typeof api.getMe>>['user']
  spotifyAccess: boolean | null
  reconnectRequired: boolean
  terms: TermsStatus | null
}> {
  try {
    const { user, spotifyAccess, reconnectRequired, terms } = await api.getMe()
    return {
      status: user ? 'authenticated' : 'anonymous',
      user,
      spotifyAccess: spotifyAccess ?? null,
      reconnectRequired: reconnectRequired ?? false,
      terms,
    }
  } catch (error) {
    // Definitive client errors → treat as logged out.
    if (error instanceof ApiError && error.status >= 400 && error.status < 500) {
      return {
        status: 'anonymous',
        user: null,
        spotifyAccess: null,
        reconnectRequired: false,
        terms: null,
      }
    }
    // Network / 5xx while API is restarting — cookie may still be valid.
    return {
      status: 'unreachable',
      user: null,
      spotifyAccess: null,
      reconnectRequired: false,
      terms: null,
    }
  }
}

async function endSession(): Promise<void> {
  needsRetry = false
  const { status, spotifyAccess, terms } = await probeSession()
  useAuthStore
    .getState()
    .setSession(
      null,
      status === 'anonymous' ? spotifyAccess : null,
      false,
      status === 'anonymous' ? terms : null,
    )
}

async function runSessionRefresh(retries: boolean): Promise<void> {
  const { setSession, setLoading, setInitialized, setSessionUnreachable } =
    useAuthStore.getState()
  setLoading(true)
  const delays = retries ? RETRY_DELAYS_MS : [0]

  let last: SessionProbe = 'unreachable'
  for (const delay of delays) {
    if (delay > 0) {
      await sleep(delay)
    }
    const result = await probeSession()
    last = result.status
    if (result.status !== 'unreachable') {
      setSession(
        result.user,
        result.spotifyAccess,
        result.reconnectRequired,
        result.terms,
      )
      setSessionUnreachable(false)
      needsRetry = false
      break
    }
    // unreachable → keep trying
  }

  if (last === 'unreachable') {
    // Don't invent a logout: leave user as-is and retry when the tab
    // becomes visible again (typical after `npm run restart`).
    needsRetry = true
    const { user, terms } = useAuthStore.getState()
    setSessionUnreachable(user === null && terms === null)
  }

  setLoading(false)
  setInitialized(true)
}

export function refreshSession(
  options: { retries?: boolean } = {},
): Promise<void> {
  inFlightRefresh ??= runSessionRefresh(options.retries !== false).finally(
    () => {
      inFlightRefresh = null
    },
  )
  return inFlightRefresh
}

export function useAuthBootstrap(): void {
  useEffect(
    () =>
      onSessionAccessChanged(() => {
        void refreshSession({ retries: false })
      }),
    [],
  )

  useEffect(() => {
    if (!useAuthStore.getState().isInitialized) {
      void refreshSession({ retries: true })
    }
  }, [])

  useEffect(() => {
    const retryIfNeeded = () => {
      if (
        document.visibilityState === 'visible' &&
        needsRetry &&
        !useAuthStore.getState().isLoading
      ) {
        void refreshSession({ retries: true })
      }
    }
    document.addEventListener('visibilitychange', retryIfNeeded)
    window.addEventListener('focus', retryIfNeeded)
    window.addEventListener('online', retryIfNeeded)
    return () => {
      document.removeEventListener('visibilitychange', retryIfNeeded)
      window.removeEventListener('focus', retryIfNeeded)
      window.removeEventListener('online', retryIfNeeded)
    }
  }, [])
}

export function useAuth() {
  const user = useAuthStore((s) => s.user)
  const isLoading = useAuthStore((s) => s.isLoading)
  const isInitialized = useAuthStore((s) => s.isInitialized)
  const reconnectRequired = useAuthStore((s) => s.reconnectRequired)

  const login = useCallback(() => {
    window.location.href = api.loginUrl()
  }, [])

  const logout = useCallback(async () => {
    try {
      await api.logout()
    } finally {
      await endSession()
    }
  }, [])

  const deleteAccount = useCallback(async () => {
    await api.deleteAccount()
    await endSession()
  }, [])

  return {
    user,
    reconnectRequired,
    isLoading,
    isInitialized,
    isAuthenticated: Boolean(user),
    login,
    logout,
    deleteAccount,
    refresh: refreshSession,
  }
}
