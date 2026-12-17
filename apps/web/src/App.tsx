import { Suspense } from 'react'
import { Navigate, Route, Routes } from 'react-router-dom'
import { useAuthBootstrap } from '@/hooks/use-auth'
import { useRouteScrollRestoration } from '@/hooks/use-route-scroll-restoration'
import { useT } from '@/i18n/use-t'
import { RouteErrorBoundary } from '@/components/recovery/route-recovery'
import { AppShell } from '@/components/layout/app-shell'
import { DocumentMetadata } from '@/components/layout/document-metadata'
import { PlaylistRunSafeguards } from '@/components/layout/playlist-run-safeguards'
import { SpotifyAccessRoute } from '@/components/layout/spotify-access-route'
import { SpotifyOnlyRoute } from '@/components/layout/spotify-only-route'
import { ConnectTermsDialog } from '@/components/layout/connect-terms-dialog'
import { LegacyRouteRedirect } from '@/components/layout/legacy-route-redirect'
import { TermsRoute } from '@/components/layout/terms-route'
import { Spinner } from '@/components/ui/spinner'
import { isAiCreationEnabled } from '@/lib/ai-creation'
import {
  AI_PATH,
  APP_HOME_PATH,
  DISCOVER_PATH,
  LIBRARY_PATH,
  MIX_PATH,
  SPOTIFY_ACCESS_PATH,
  STATS_PATH,
} from '@/lib/app-routes'
import { LEGACY_APP_ROUTES } from '@/lib/legacy-app-routes'
import { lazyRoute } from '@/lib/runtime-recovery/lazy-route'

const AppHomePage = lazyRoute(() =>
  import('@/pages/app-home-page').then((module) => ({
    default: module.AppHomePage,
  })),
)
const LandingPage = lazyRoute(() =>
  import('@/pages/landing-page').then((module) => ({
    default: module.LandingPage,
  })),
)
const MixPlaylistPage = lazyRoute(() =>
  import('@/pages/mix-playlist-page').then((module) => ({
    default: module.MixPlaylistPage,
  })),
)
const DiscoverPlaylistPage = lazyRoute(() =>
  import('@/pages/discover-playlist-page').then((module) => ({
    default: module.DiscoverPlaylistPage,
  })),
)
const AiPlaylistPage = lazyRoute(() =>
  import('@/pages/ai-playlist-page').then((module) => ({
    default: module.AiPlaylistPage,
  })),
)
const LibraryPage = lazyRoute(() =>
  import('@/pages/library-page').then((module) => ({
    default: module.LibraryPage,
  })),
)
const PrivacyPage = lazyRoute(() =>
  import('@/pages/privacy-page').then((module) => ({
    default: module.PrivacyPage,
  })),
)
const TermsPage = lazyRoute(() =>
  import('@/pages/terms-page').then((module) => ({
    default: module.TermsPage,
  })),
)
const SpotifyAccessPage = lazyRoute(() =>
  import('@/pages/spotify-access-page').then((module) => ({
    default: module.SpotifyAccessPage,
  })),
)
const StatsPage = lazyRoute(() =>
  import('@/pages/stats-page').then((module) => ({
    default: module.StatsPage,
  })),
)

export default function App() {
  useAuthBootstrap()
  useRouteScrollRestoration()

  return (
    <>
      <DocumentMetadata />
      <RouteErrorBoundary>
        <Suspense fallback={<RouteLoading />}>
          <Routes>
            <Route path="/" element={<LandingPage />} />
            <Route path="/privacy" element={<PrivacyPage />} />
            <Route path="/terms" element={<TermsPage />} />
            <Route path={SPOTIFY_ACCESS_PATH} element={<SpotifyAccessPage />} />
            <Route element={<AppShell />}>
              <Route element={<TermsRoute />}>
                <Route path={APP_HOME_PATH} element={<AppHomePage />} />
                <Route element={<SpotifyAccessRoute />}>
                  <Route path={MIX_PATH} element={<MixPlaylistPage />} />
                  <Route path={DISCOVER_PATH} element={<DiscoverPlaylistPage />} />
                  {isAiCreationEnabled() ? (
                    <Route path={AI_PATH} element={<AiPlaylistPage />} />
                  ) : null}
                  <Route
                    element={
                      <SpotifyOnlyRoute
                        capability="canUseLibrary"
                        feature="library"
                      />
                    }
                  >
                    <Route path={LIBRARY_PATH} element={<LibraryPage />} />
                  </Route>
                  <Route
                    element={
                      <SpotifyOnlyRoute capability="canUseStats" feature="stats" />
                    }
                  >
                    <Route path={STATS_PATH} element={<StatsPage />} />
                  </Route>
                </Route>
              </Route>
            </Route>
            {Object.entries(LEGACY_APP_ROUTES).map(([from, to]) => (
              <Route
                key={from}
                path={from}
                element={<LegacyRouteRedirect to={to} />}
              />
            ))}
            <Route path="*" element={<Navigate to="/" replace />} />
          </Routes>
        </Suspense>
      </RouteErrorBoundary>
      <PlaylistRunSafeguards />
      <ConnectTermsDialog />
    </>
  )
}

function RouteLoading() {
  const t = useT()
  return (
    <output
      className="bg-atmosphere flex min-h-svh items-center justify-center"
      aria-label={t('common.loading')}
    >
      <Spinner size="lg" />
    </output>
  )
}
