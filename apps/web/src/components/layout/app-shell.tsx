import { useEffect, useState } from 'react'
import { Link, Outlet, useLocation, useNavigate } from 'react-router-dom'
import { useQueryClient } from '@tanstack/react-query'
import { AI_SESSION_QUERY_KEY } from '@/hooks/use-ai-session'
import { useAuth } from '@/hooks/use-auth'
import { ApiError } from '@/lib/api'
import { useCapabilities } from '@/hooks/use-capabilities'
import { LanguageSwitcher } from '@/components/layout/language-switcher'
import { MelofuseLogo } from '@/components/brand/melofuse-mark'
import { PrimaryNav } from '@/components/layout/primary-nav'
import { SectionNav } from '@/components/layout/section-nav'
import { AccountMenu } from '@/components/layout/account-menu'
import { ConnectSpotifyButton } from '@/components/layout/connect-spotify-button'
import { readSpotifyRequiredState } from '@/lib/spotify-required'
import { cancelAiAttempt } from '@/lib/ai-attempt-cancellation'
import {
  clearStoredAiSession,
  readStoredAiSession,
} from '@/lib/ai-session-storage'
import { clearStoredGuestResult } from '@/lib/guest-result-storage'
import { clearStoredSpotifyPreview } from '@/lib/spotify-preview-storage'
import { consumeAppReturnTarget } from '@/lib/app-return-target'
import {
  appSectionOf,
  showsSectionLinks,
  usesShellWidth,
  visibleSections,
} from '@/lib/app-navigation'
import { APP_HOME_PATH } from '@/lib/app-routes'
import { ReconnectNotice } from '@/components/layout/reconnect-notice'
import { SpotifyRequiredNotice } from '@/components/layout/spotify-required-notice'
import { Footer } from '@/components/layout/footer'
import { ConfirmDialog } from '@/components/ui/dialog'
import { PlaylistRunStatus } from '@/components/layout/playlist-run-status'
import { useTerms } from '@/hooks/use-terms'
import { useGenerationStore } from '@/stores/generation-store'
import { usePlaylistRunStore } from '@/stores/playlist-run-store'
import { useT } from '@/i18n/use-t'
import { cn, focusRing, pageGutter, shellGutter } from '@/lib/utils'

const USER_SCOPED_QUERY_KEYS = [
  ['playlists'],
  ['playlist-recipe'],
  ['usage-stats'],
  ['playback-devices'],
  [AI_SESSION_QUERY_KEY],
] as const

const AI_CANCEL_BEFORE_LOGOUT_TIMEOUT_MS = 3_000

export function AppShell() {
  const { user, reconnectRequired, login, logout, deleteAccount, refresh } =
    useAuth()
  const [deleteOpen, setDeleteOpen] = useState(false)
  const [deleting, setDeleting] = useState(false)
  const [deleteFailure, setDeleteFailure] = useState<
    'failed' | 'sessionExpired' | null
  >(null)
  const capabilities = useCapabilities()
  const location = useLocation()
  const navigate = useNavigate()
  const queryClient = useQueryClient()
  const t = useT()
  const { accepted: termsAccepted } = useTerms()
  const sections = visibleSections({
    isResolved: capabilities.isResolved,
    canGenerate: capabilities.canGenerate,
    canUseLibrary: capabilities.canUseLibrary,
    termsAccepted,
  })
  const section = appSectionOf(location.pathname)
  const spotifyRequired =
    capabilities.mode === 'guest'
      ? readSpotifyRequiredState(location.state)
      : null

  useEffect(() => {
    if (location.pathname !== APP_HOME_PATH) {
      return
    }
    const returnTarget = consumeAppReturnTarget()
    if (returnTarget) {
      void navigate(returnTarget, { replace: true })
    }
  }, [location.pathname, navigate])

  function forgetUserScopedQueries() {
    clearStoredAiSession()
    for (const queryKey of USER_SCOPED_QUERY_KEYS) {
      void queryClient.cancelQueries({ queryKey })
      queryClient.removeQueries({ queryKey })
    }
  }

  function cancelActiveGenerations() {
    useGenerationStore.getState().cancelActive()
    usePlaylistRunStore.getState().discard()
  }

  async function logOut() {
    const abandonedAiSession = readStoredAiSession()
    cancelActiveGenerations()
    void navigate(APP_HOME_PATH, { replace: true, state: null })
    try {
      // The cancel request needs the session cookie that logout clears.
      await cancelAiAttempt(abandonedAiSession, {
        signal: AbortSignal.timeout(AI_CANCEL_BEFORE_LOGOUT_TIMEOUT_MS),
      })
      await logout()
    } finally {
      forgetUserScopedQueries()
    }
  }

  function openDeleteAccount() {
    setDeleteFailure(null)
    setDeleteOpen(true)
  }

  function cancelDeleteAccount() {
    if (deleting) {
      return
    }
    setDeleteOpen(false)
    if (deleteFailure === 'sessionExpired') {
      void refresh({ retries: false })
    }
    setDeleteFailure(null)
  }

  async function confirmDeleteAccount() {
    if (deleting) {
      return
    }
    setDeleting(true)
    setDeleteFailure(null)
    try {
      await deleteAccount()
      // Only the deleted session navigates, and only once it is really gone.
      // Navigating before the request and undoing it on failure raced with the
      // route guard's own redirect and could strand the user on the App Home.
      void navigate(APP_HOME_PATH, { replace: true, state: null })
      setDeleteOpen(false)
      cancelActiveGenerations()
      forgetUserScopedQueries()
      clearStoredSpotifyPreview()
      clearStoredGuestResult()
    } catch (error) {
      setDeleteFailure(
        error instanceof ApiError && error.status === 401
          ? 'sessionExpired'
          : 'failed',
      )
    } finally {
      setDeleting(false)
    }
  }

  function dismissSpotifyRequired() {
    void navigate(location.pathname, { replace: true, state: null })
  }

  return (
    <div className="bg-atmosphere relative flex min-h-svh flex-col overflow-x-hidden">
      <a
        href="#main-content"
        className={cn(
          'sr-only rounded-control bg-accent px-4 py-2 text-sm font-medium text-on-accent focus:not-sr-only focus:fixed focus:left-4 focus:top-3 focus:z-50',
          focusRing,
        )}
      >
        {t('nav.skipToContent')}
      </a>
      <header className="sticky top-0 z-30 border-b border-divider bg-canvas/85 backdrop-blur-md">
        <div
          className={cn(
            shellGutter,
            'flex h-14 items-center gap-2 sm:gap-4 lg:h-17 lg:gap-6',
          )}
        >
          <Link
            to={APP_HOME_PATH}
            aria-label={t('nav.appHome')}
            className={cn(
              'inline-flex shrink-0 items-center rounded-control transition-opacity hover:opacity-80',
              focusRing,
            )}
          >
            <MelofuseLogo decorative wordmarkClassName="max-[419px]:sr-only" />
          </Link>

          <PrimaryNav sections={sections} />

          <div className="ml-auto flex shrink-0 items-center gap-0.5 sm:gap-1">
            <LanguageSwitcher />
            {capabilities.mode === 'spotify' ? (
              <AccountMenu
                displayName={user?.displayName}
                imageUrl={user?.imageUrl}
                showPreferences={capabilities.canGenerate}
                onLogOut={() => void logOut()}
                onDeleteAccount={openDeleteAccount}
              />
            ) : null}
            {capabilities.isResolved && capabilities.mode === 'guest' ? (
              <ConnectSpotifyButton compact />
            ) : null}
          </div>
        </div>
      </header>

      <main
        id="main-content"
        tabIndex={-1}
        className={cn(
          usesShellWidth(location.pathname) ? shellGutter : pageGutter,
          'relative z-10 flex-1 py-8 outline-none sm:py-10',
        )}
      >
        {capabilities.mode === 'spotify' && reconnectRequired ? (
          <ReconnectNotice />
        ) : null}
        {spotifyRequired ? (
          <SpotifyRequiredNotice
            feature={spotifyRequired}
            onDismiss={dismissSpotifyRequired}
          />
        ) : null}
        {showsSectionLinks(section, location.pathname, sections) ? (
          <SectionNav section={section} />
        ) : null}
        <Outlet />
      </main>

      <Footer />

      <PlaylistRunStatus />

      <ConfirmDialog
        open={deleteOpen}
        title={t('account.delete.title')}
        description={t('account.delete.body')}
        details={t('account.delete.spotifyNote')}
        error={
          deleteFailure === 'sessionExpired'
            ? t('account.delete.sessionExpired')
            : deleteFailure === 'failed'
              ? t('account.delete.error')
              : null
        }
        confirmLabel={
          deleteFailure === 'sessionExpired'
            ? t('account.delete.signIn')
            : t('account.delete.confirm')
        }
        cancelLabel={t('common.cancel')}
        workingLabel={t('account.delete.working')}
        danger
        busy={deleting}
        onCancel={cancelDeleteAccount}
        onConfirm={() =>
          deleteFailure === 'sessionExpired'
            ? login()
            : void confirmDeleteAccount()
        }
      />
    </div>
  )
}
