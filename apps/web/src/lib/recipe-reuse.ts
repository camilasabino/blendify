import type {
  PlaylistGeneration,
  PlaylistKind,
  PopularityMode,
  SelectionFilters,
  TrackOrderMode,
} from '@blendify/contracts'
import type { Artist, Genre } from '@/lib/api'
import { DISCOVER_PATH, MIX_PATH } from '@/lib/app-routes'

export const MIX_ARTIST_TRACKS_PER_SEED = 10
export const MIX_GENRE_TRACKS_PER_SEED = 25
export const DISCOVER_TRACK_COUNT = 10

export type RecipeReuseSurface = 'mix' | 'discover'

export type UnavailableGenre = {
  id: string
  name: string
}

export type RecipeExclusionsDraft = {
  artists: string[]
  tracks: { title: string; artist: string | null }[]
}

export type DiscoverTrackSeed = {
  id: string
  name: string
  artistId: string
  artistName: string
  albumImageUrl?: string | null
  uri?: string
  durationMs?: number
  popularity?: number | null
  explicit?: boolean
  artists?: { id?: string; name: string }[]
  externalUrl?: string | null
}

export type MixRecipeDraft = {
  mode: 'artists' | 'genres'
  artists: Artist[]
  genres: Genre[]
  unavailableGenres: UnavailableGenre[]
  filters: SelectionFilters
  popularity: PopularityMode
  orderMode: TrackOrderMode
  tracksPerArtist: number
  tracksPerGenre: number
  exclusions: RecipeExclusionsDraft
  targetDurationMinutes: number | null
}

export type DiscoverRecipeDraft = {
  seedMode: 'artist' | 'track'
  artist: Artist | null
  track: DiscoverTrackSeed | null
  filters: SelectionFilters
  popularity: PopularityMode
  orderMode: TrackOrderMode
  targetTrackCount: number
  exclusions: RecipeExclusionsDraft
  targetDurationMinutes: number | null
}

type CatalogGenre = {
  id: string
  name: string
  labels?: Genre['labels']
}

export function reuseSurface(kind: PlaylistKind): RecipeReuseSurface {
  if (kind === 'artist_mix' || kind === 'genre_mix') {
    return 'mix'
  }
  return 'discover'
}

export function reusePath(kind: PlaylistKind, playlistId: string): string {
  const surface = reuseSurface(kind)
  const pathname = surface === 'mix' ? MIX_PATH : DISCOVER_PATH
  return `${pathname}?reuse=${encodeURIComponent(playlistId)}`
}

export function mixDraftFromRecipe(
  generation: PlaylistGeneration,
  catalog: readonly CatalogGenre[],
): MixRecipeDraft | null {
  if (generation.kind !== 'artist_mix' && generation.kind !== 'genre_mix') {
    return null
  }

  const shared = sharedDraft(generation)
  if (generation.kind === 'artist_mix') {
    return {
      ...shared,
      mode: 'artists',
      artists: generation.seeds.map((seed) => ({
        id: seed.id,
        name: seed.name,
        imageUrl: null,
      })),
      genres: [],
      unavailableGenres: [],
      tracksPerArtist: generation.tracksPerSeed,
      tracksPerGenre: MIX_GENRE_TRACKS_PER_SEED,
    }
  }

  const known = new Map(catalog.map((genre) => [genre.id, genre]))
  const genres: Genre[] = []
  const unavailableGenres: UnavailableGenre[] = []
  for (const seed of generation.seeds) {
    const match = known.get(seed.id)
    if (!match) {
      unavailableGenres.push({ id: seed.id, name: seed.name })
      continue
    }
    genres.push({
      id: match.id,
      name: match.name,
      ...(match.labels ? { labels: match.labels } : {}),
    })
  }

  return {
    ...shared,
    mode: 'genres',
    artists: [],
    genres,
    unavailableGenres,
    tracksPerArtist: MIX_ARTIST_TRACKS_PER_SEED,
    tracksPerGenre: generation.tracksPerSeed,
  }
}

export function discoverDraftFromRecipe(
  generation: PlaylistGeneration,
): DiscoverRecipeDraft | null {
  if (generation.kind !== 'discover_artist' && generation.kind !== 'discover_track') {
    return null
  }

  const shared = sharedDraft(generation)
  if (generation.kind === 'discover_artist') {
    return {
      ...shared,
      seedMode: 'artist',
      artist: {
        id: generation.seed.id,
        name: generation.seed.name,
        imageUrl: generation.seed.imageUrl ?? null,
      },
      track: null,
      targetTrackCount: generation.targetTrackCount,
    }
  }

  const seed = generation.seed
  return {
    ...shared,
    seedMode: 'track',
    artist: null,
    track: {
      id: seed.id,
      name: seed.name,
      artistId: seed.artistId,
      artistName: seed.artistName,
      albumImageUrl: seed.albumImageUrl ?? null,
      ...(seed.uri ? { uri: seed.uri } : {}),
      ...(seed.durationMs !== undefined ? { durationMs: seed.durationMs } : {}),
      ...(seed.popularity !== undefined ? { popularity: seed.popularity } : {}),
    },
    targetTrackCount: generation.targetTrackCount,
  }
}

export function recipeConstraintPayload(
  exclusions: RecipeExclusionsDraft,
  targetDurationMinutes: number | null,
): {
  exclusions: RecipeExclusionsDraft
  targetDurationMinutes: number | null
} {
  return {
    exclusions: {
      artists: [...exclusions.artists],
      tracks: exclusions.tracks.map((track) => ({ ...track })),
    },
    targetDurationMinutes,
  }
}

export function discoverTrackRequestSeed(track: DiscoverTrackSeed): {
  id: string
  name: string
  artistId: string
  artistName: string
  albumImageUrl: string | null
  uri?: string
  durationMs?: number
  popularity?: number | null
} {
  return {
    id: track.id,
    name: track.name,
    artistId: track.artistId,
    artistName: track.artistName,
    albumImageUrl: track.albumImageUrl ?? null,
    ...(track.uri ? { uri: track.uri } : {}),
    ...(track.durationMs !== undefined ? { durationMs: track.durationMs } : {}),
    ...(track.popularity !== undefined ? { popularity: track.popularity } : {}),
  }
}

export function omittedSeedNames(
  requested: readonly { id: string; name: string }[],
  resolvedIds: readonly string[],
): string[] {
  const resolved = new Set(resolvedIds)
  return requested.filter((seed) => !resolved.has(seed.id)).map((seed) => seed.name)
}

export function emptyExclusions(): RecipeExclusionsDraft {
  return { artists: [], tracks: [] }
}

export function artistWithArtwork<T extends { id: string; imageUrl?: string | null }>(
  artist: T,
  images: Readonly<Record<string, string>>,
): T {
  if (artist.imageUrl) {
    return artist
  }
  const imageUrl = httpsArtwork(images[artist.id])
  if (!imageUrl) {
    return artist
  }
  return { ...artist, imageUrl }
}

export function artistsWithArtwork<T extends { id: string; imageUrl?: string | null }>(
  artists: readonly T[],
  images: Readonly<Record<string, string>>,
): T[] {
  return artists.map((artist) => artistWithArtwork(artist, images))
}

export function trackWithArtwork<T extends { id: string; albumImageUrl?: string | null }>(
  track: T | null,
  images: Readonly<Record<string, string>>,
): T | null {
  if (!track || track.albumImageUrl) {
    return track
  }
  const albumImageUrl = httpsArtwork(images[track.id])
  if (!albumImageUrl) {
    return track
  }
  return { ...track, albumImageUrl }
}

function httpsArtwork(url: string | undefined): string | null {
  if (!url?.startsWith('https://')) {
    return null
  }
  return url
}

function sharedDraft(generation: PlaylistGeneration): {
  filters: SelectionFilters
  popularity: PopularityMode
  orderMode: TrackOrderMode
  exclusions: RecipeExclusionsDraft
  targetDurationMinutes: number | null
} {
  const range = generation.filters.releaseRange
  return {
    filters: {
      region: generation.filters.region,
      femaleVocals: generation.filters.femaleVocals,
      releaseRange: range ? { ...range } : null,
      excludeLive: generation.filters.excludeLive,
    },
    popularity: generation.popularity,
    orderMode: generation.orderMode,
    exclusions: {
      artists: [...generation.exclusions.artists],
      tracks: generation.exclusions.tracks.map((track) => ({ ...track })),
    },
    targetDurationMinutes:
      generation.targetDurationMinutes !== null && generation.targetDurationMinutes > 0
        ? generation.targetDurationMinutes
        : null,
  }
}
