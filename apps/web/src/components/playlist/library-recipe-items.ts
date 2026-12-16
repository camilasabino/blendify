import type { PlaylistDetail, PlaylistGeneration } from '@blendify/contracts'
import {
  ORDER_OPTIONS,
  POPULARITY_OPTIONS,
  selectionFilterLabels,
} from '@/components/playlist/generation-options'
import { libraryGenerationKindKey } from '@/components/playlist/library-list-helpers'
import type { RecipeSummaryItem } from '@/components/playlist/recipe-summary'
import type { MessageKey } from '@/i18n/messages'
import { formatSongCount } from '@/lib/song-count'
import { resolveSpotifyUrl } from '@/lib/spotify-links'
import { formatListeningTime } from '@/lib/utils'

type Translate = (
  key: MessageKey,
  vars?: Record<string, string | number>,
) => string

type GenreLabel = (genre: { id?: string; name: string }) => string

export type LibraryRecipeSeed = Readonly<{
  id: string
  name: string
  imageUrl?: string | null
  artwork?: 'album'
  genre?: Readonly<{ id: string; name: string }>
  link?: Readonly<{ href: string; label: string }>
}>

export function libraryRecipeSeeds(
  generation: PlaylistGeneration,
  t: Translate,
  genreLabel: GenreLabel,
): LibraryRecipeSeed[] {
  switch (generation.kind) {
    case 'artist_mix':
      return generation.seeds.map((seed) => ({
        id: seed.id,
        name: seed.name,
        imageUrl: seed.imageUrl,
        link: artistLink(seed, t),
      }))
    case 'genre_mix':
      return generation.seeds.map((seed) => ({
        id: seed.id,
        name: localizedGenre(seed, genreLabel),
        genre: { id: seed.id, name: seed.name },
      }))
    case 'discover_artist':
      return [
        {
          id: generation.seed.id,
          name: generation.seed.name,
          imageUrl: generation.seed.imageUrl,
          link: artistLink(generation.seed, t),
        },
      ]
    case 'discover_track':
      return [
        {
          id: generation.seed.id,
          name: t('library.recipeTrackSeed', {
            title: generation.seed.name,
            artist: generation.seed.artistName,
          }),
          imageUrl: generation.seed.albumImageUrl,
          artwork: 'album',
          link: trackLink(generation.seed, t),
        },
      ]
  }
}

export function buildLibraryRecipeItems(
  detail: PlaylistDetail,
  t: Translate,
): RecipeSummaryItem[] {
  const generation = detail.generation
  const filters = selectionFilterLabels(generation.filters, t)
  const exclusions = exclusionValue(generation, t)
  const duration = durationValue(generation, t)

  return [
    {
      label: t('library.recipeKind'),
      value: t(libraryGenerationKindKey(generation.kind)),
    },
    {
      label: t('create.reach'),
      value: optionLabel(POPULARITY_OPTIONS, generation.popularity, t),
    },
    requestedSize(generation, t),
    {
      label: t('create.order'),
      value: optionLabel(ORDER_OPTIONS, generation.orderMode, t),
    },
    ...(filters.length > 0
      ? [{ label: t('recipe.filters'), value: filters.join(' · ') }]
      : []),
    ...(exclusions
      ? [{ label: t('library.recipeExclusions'), value: exclusions }]
      : []),
    ...(duration
      ? [{ label: t('library.recipeDuration'), value: duration }]
      : []),
    {
      label: t('library.recipeResult'),
      value: originalResult(detail, t),
    },
  ]
}

function requestedSize(
  generation: PlaylistGeneration,
  t: Translate,
): RecipeSummaryItem {
  if (generation.kind === 'artist_mix') {
    return {
      label: t('library.recipePerArtist'),
      value: formatSongCount(generation.tracksPerSeed, t),
    }
  }
  if (generation.kind === 'genre_mix') {
    return {
      label: t('library.recipePerGenre'),
      value: formatSongCount(generation.tracksPerSeed, t),
    }
  }
  return {
    label: t('discover.stepDetails'),
    value: formatSongCount(generation.targetTrackCount, t),
  }
}

function artistLink(
  seed: { id: string; name: string },
  t: Translate,
): LibraryRecipeSeed['link'] {
  const href = resolveSpotifyUrl('artist', null, seed.id)
  return href
    ? { href, label: t('spotify.openArtist', { name: seed.name }) }
    : undefined
}

function trackLink(
  seed: { id: string; name: string; artistName: string },
  t: Translate,
): LibraryRecipeSeed['link'] {
  const href = resolveSpotifyUrl('track', null, seed.id)
  return href
    ? {
        href,
        label: t('guestResult.openTrackInSpotify', {
          track: seed.name,
          artists: seed.artistName,
        }),
      }
    : undefined
}

function localizedGenre(
  seed: { id: string; name: string },
  genreLabel: GenreLabel,
): string {
  const fromId = genreLabel({ id: seed.id, name: seed.name })
  if (fromId !== seed.name) {
    return fromId
  }
  return genreLabel({ name: seed.name })
}

function exclusionValue(
  generation: PlaylistGeneration,
  t: Translate,
): string | null {
  const names = [
    ...generation.exclusions.artists,
    ...generation.exclusions.tracks.map((track) =>
      track.artist
        ? t('library.recipeTrackSeed', {
            title: track.title,
            artist: track.artist,
          })
        : track.title,
    ),
  ]
  return names.length > 0 ? names.join(' · ') : null
}

function durationValue(
  generation: PlaylistGeneration,
  t: Translate,
): string | null {
  const minutes = generation.targetDurationMinutes
  if (minutes === null || minutes <= 0) {
    return null
  }
  return t('library.recipeMinutes', { count: minutes })
}

function originalResult(detail: PlaylistDetail, t: Translate): string {
  const songs = formatSongCount(detail.trackCount, t)
  if (detail.totalDurationMs <= 0) {
    return songs
  }
  return `${songs} · ${formatListeningTime(detail.totalDurationMs)}`
}

function optionLabel<T extends string>(
  options: readonly { value: T; labelKey: MessageKey }[],
  value: T,
  t: Translate,
): string {
  const match = options.find((option) => option.value === value)
  return match ? t(match.labelKey) : value
}
