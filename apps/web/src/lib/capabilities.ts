import type { User } from '@/lib/api'

export type AppMode = 'guest' | 'spotify'

export type AppCapabilities = {
  mode: AppMode
  isResolved: boolean
  canGenerate: boolean
  canPublishToSpotify: boolean
  canUseLibrary: boolean
  canUseStats: boolean
  canUsePlayback: boolean
}

export type SpotifyOnlyCapability = 'canUseLibrary' | 'canUseStats'

export function deriveCapabilities(state: {
  user: User | null
  spotifyAccess: boolean | null
  isInitialized: boolean
}): AppCapabilities {
  const hasSpotifySession = state.user !== null
  return {
    mode: hasSpotifySession ? 'spotify' : 'guest',
    isResolved: state.isInitialized,
    canGenerate: state.spotifyAccess !== false,
    canPublishToSpotify: hasSpotifySession,
    canUseLibrary: hasSpotifySession,
    canUseStats: hasSpotifySession,
    canUsePlayback: hasSpotifySession,
  }
}
