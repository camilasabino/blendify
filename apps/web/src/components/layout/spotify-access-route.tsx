import { Outlet } from 'react-router-dom'
import { RouteSpinner } from '@/components/layout/route-spinner'
import { SpotifyAccessRestricted } from '@/components/layout/spotify-access-restricted'
import { useCapabilities } from '@/hooks/use-capabilities'

export function SpotifyAccessRoute() {
  const { isResolved, canGenerate } = useCapabilities()

  if (!isResolved) {
    return <RouteSpinner />
  }

  return canGenerate ? <Outlet /> : <SpotifyAccessRestricted />
}
