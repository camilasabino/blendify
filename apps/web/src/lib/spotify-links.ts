import { toSpotifyUrl } from '@/lib/utils'

export type SpotifyEntity = 'artist' | 'track' | 'playlist'

const SPOTIFY_ID_PATTERN = /^[A-Za-z0-9]{1,64}$/

export function canonicalSpotifyUrl(
  entity: SpotifyEntity,
  id: string | null | undefined,
): string | null {
  const trimmed = id?.trim()
  if (!trimmed || !SPOTIFY_ID_PATTERN.test(trimmed)) {
    return null
  }
  return `https://open.spotify.com/${entity}/${trimmed}`
}

export function resolveSpotifyUrl(
  entity: SpotifyEntity,
  providerUrl: string | null | undefined,
  id: string | null | undefined,
): string | null {
  return toSpotifyUrl(providerUrl) ?? canonicalSpotifyUrl(entity, id)
}

export function trackSpotifyUrl(track: {
  id: string
  externalUrl?: string | null
}): string | null {
  return resolveSpotifyUrl('track', track.externalUrl, track.id)
}

export function artistSpotifyUrl(artist: {
  id: string
  externalUrl?: string | null
}): string | null {
  return resolveSpotifyUrl('artist', artist.externalUrl, artist.id)
}
