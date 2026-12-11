import { Navigate, Outlet } from 'react-router-dom'
import { RouteSpinner } from '@/components/layout/route-spinner'
import { useCapabilities } from '@/hooks/use-capabilities'
import { APP_HOME_PATH } from '@/lib/app-routes'
import type { SpotifyOnlyCapability } from '@/lib/capabilities'
import type {
  SpotifyOnlyFeature,
  SpotifyRequiredState,
} from '@/lib/spotify-required'

export function SpotifyOnlyRoute({
  capability,
  feature,
}: Readonly<{
  capability: SpotifyOnlyCapability
  feature: SpotifyOnlyFeature
}>) {
  const capabilities = useCapabilities()

  if (!capabilities.isResolved) {
    return <RouteSpinner />
  }

  if (!capabilities[capability]) {
    const state: SpotifyRequiredState = { spotifyRequired: feature }
    return <Navigate to={APP_HOME_PATH} replace state={state} />
  }

  return <Outlet />
}
