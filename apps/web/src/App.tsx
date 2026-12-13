import { lazy, Suspense } from 'react'
import { Navigate, Route, Routes } from 'react-router-dom'
import { useAuthBootstrap } from '@/hooks/use-auth'
import { useRouteScrollRestoration } from '@/hooks/use-route-scroll-restoration'
import { useT } from '@/i18n/use-t'
import { AppShell } from '@/components/layout/app-shell'
import { DocumentMetadata } from '@/components/layout/document-metadata'
import { PlaylistRunSafeguards } from '@/components/layout/playlist-run-safeguards'
import { SpotifyAccessRoute } from '@/components/layout/spotify-access-route'
import { SpotifyOnlyRoute } from '@/components/layout/spotify-only-route'
import { ConnectTermsDialog } from '@/components/layout/connect-terms-dialog'
import { TermsRoute } from '@/components/layout/terms-route'
import { Spinner } from '@/components/ui/spinner'
import { isAiCreationEnabled } from '@/lib/ai-creation'
import { APP_HOME_PATH, SPOTIFY_ACCESS_PATH } from '@/lib/app-routes'

const AppHomePage = lazy(() =>
  import('@/pages/app-home-page').then((module) => ({
    default: module.AppHomePage,
  })),
)
const LandingPage = lazy(() =>
  import('@/pages/landing-page').then((module) => ({
    default: module.LandingPage,
  })),
)
const MixPlaylistPage = lazy(() =>
  import('@/pages/mix-playlist-page').then((module) => ({
    default: module.MixPlaylistPage,
  })),
)
const DiscoverPlaylistPage = lazy(() =>
  import('@/pages/discover-playlist-page').then((module) => ({
    default: module.DiscoverPlaylistPage,
  })),
)
const AiPlaylistPage = lazy(() =>
  import('@/pages/ai-playlist-page').then((module) => ({
    default: module.AiPlaylistPage,
  })),
)
const LibraryPage = lazy(() =>
  import('@/pages/library-page').then((module) => ({
    default: module.LibraryPage,
  })),
)
const PrivacyPage = lazy(() =>
  import('@/pages/privacy-page').then((module) => ({
    default: module.PrivacyPage,
  })),
)
const TermsPage = lazy(() =>
  import('@/pages/terms-page').then((module) => ({
    default: module.TermsPage,
  })),
)
const SpotifyAccessPage = lazy(() =>
  import('@/pages/spotify-access-page').then((module) => ({
    default: module.SpotifyAccessPage,
  })),
)
const StatsPage = lazy(() =>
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
      <Suspense fallback={<RouteLoading />}>
        <Routes>
          <Route path="/" element={<LandingPage />} />
          <Route path="/privacy" element={<PrivacyPage />} />
          <Route path="/terms" element={<TermsPage />} />
          <Route path={SPOTIFY_ACCESS_PATH} element={<SpotifyAccessPage />} />
          <Route path={APP_HOME_PATH} element={<AppShell />}>
            <Route element={<TermsRoute />}>
              <Route index element={<AppHomePage />} />
              <Route element={<SpotifyAccessRoute />}>
                <Route path="mix" element={<MixPlaylistPage />} />
                <Route path="discover" element={<DiscoverPlaylistPage />} />
                {isAiCreationEnabled() ? (
                  <Route path="ai" element={<AiPlaylistPage />} />
                ) : null}
                <Route
                  element={
                    <SpotifyOnlyRoute
                      capability="canUseLibrary"
                      feature="library"
                    />
                  }
                >
                  <Route path="library" element={<LibraryPage />} />
                </Route>
                <Route
                  element={
                    <SpotifyOnlyRoute capability="canUseStats" feature="stats" />
                  }
                >
                  <Route path="stats" element={<StatsPage />} />
                </Route>
              </Route>
            </Route>
          </Route>
          <Route path="*" element={<Navigate to="/" replace />} />
        </Routes>
      </Suspense>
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
