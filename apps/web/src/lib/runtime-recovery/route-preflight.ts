import { isModuleLoadError } from './module-load-error'

type RouteLoader = () => Promise<unknown>

const loaders = new Set<RouteLoader>()
let verified = false

export function registerRouteLoader(load: RouteLoader): () => void {
  loaders.add(load)
  return () => {
    loaders.delete(load)
  }
}

export function areRoutesVerified(): boolean {
  return verified
}

export async function verifyRoutesLoadable(): Promise<boolean> {
  const results = await Promise.allSettled([...loaders].map((load) => load()))
  const stale = results.some(
    (result) => result.status === 'rejected' && isModuleLoadError(result.reason),
  )
  verified = !stale
  return !stale
}

export function forgetVerifiedRoutes() {
  verified = false
}
