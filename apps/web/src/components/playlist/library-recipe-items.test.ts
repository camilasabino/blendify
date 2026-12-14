import { describe, expect, it } from 'vitest'
import type { PlaylistDetail, PlaylistGeneration } from '@blendify/contracts'
import { buildLibraryRecipeItems } from '@/components/playlist/library-recipe-items'
import { en } from '@/i18n/locales/en'
import type { MessageKey } from '@/i18n/messages'
import { jazzGeneration, spotifyJazzPlaylist } from '@/test/playlist-fixtures'

function translate(key: MessageKey, vars?: Record<string, string | number>): string {
  let text: string = en[key]
  for (const [name, value] of Object.entries(vars ?? {})) {
    text = text.replaceAll(`{${name}}`, String(value))
  }
  return text
}

function label(genre: { id?: string; name: string }): string {
  if (genre.id === 'jazz') {
    return 'Jazz catalog'
  }
  if (!genre.id && genre.name === 'Jazz') {
    return 'Jazz from the saved name'
  }
  return genre.name
}

function genreGeneration(
  overrides: Partial<Extract<PlaylistGeneration, { kind: 'genre_mix' }>> = {},
): Extract<PlaylistGeneration, { kind: 'genre_mix' }> {
  const base = jazzGeneration as Extract<PlaylistGeneration, { kind: 'genre_mix' }>
  return { ...base, ...overrides, kind: 'genre_mix' }
}

function valueOf(items: { label: string; value: unknown }[], name: string) {
  return items.find((item) => item.label === name)?.value
}

describe('buildLibraryRecipeItems', () => {
  it('uses a catalog label and falls back to the saved genre name', () => {
    const known = buildLibraryRecipeItems(spotifyJazzPlaylist, translate, label)
    expect(valueOf(known, 'Seeds')).toBe('Jazz catalog')

    const unknown: PlaylistDetail = {
      ...spotifyJazzPlaylist,
      generation: genreGeneration({
        seeds: [{ id: 'missing-id', name: 'Jazz' }],
      }),
    }
    const fallback = buildLibraryRecipeItems(unknown, translate, label)
    expect(valueOf(fallback, 'Seeds')).toBe('Jazz from the saved name')
  })

  it('keeps the requested size apart from the original result', () => {
    const items = buildLibraryRecipeItems(
      {
        ...spotifyJazzPlaylist,
        trackCount: 8,
        totalDurationMs: 1_800_000,
        generation: genreGeneration({ tracksPerSeed: 25 }),
      },
      translate,
      label,
    )

    expect(valueOf(items, 'Per genre')).toBe('25 songs')
    expect(valueOf(items, 'Original result')).toBe('8 songs · 30 min')
    expect(valueOf(items, 'Filters')).toBeUndefined()
    expect(valueOf(items, 'Exclusions')).toBeUndefined()
    expect(valueOf(items, 'Target length')).toBeUndefined()
  })

  it('shows a track seed with its artist and omits nothing that was saved', () => {
    const detail: PlaylistDetail = {
      ...spotifyJazzPlaylist,
      kind: 'discover_track',
      generation: {
        version: 2,
        kind: 'discover_track',
        targetTrackCount: 20,
        seed: {
          id: 'track-1',
          name: 'So What',
          artistId: 'artist-1',
          artistName: 'Miles Davis',
        },
        filters: {
          region: 'latin',
          femaleVocals: false,
          releaseRange: null,
          excludeLive: true,
        },
        popularity: 'rarities',
        orderMode: 'title',
        exclusions: {
          artists: [],
          tracks: [{ title: 'Untitled', artist: null }],
        },
        targetDurationMinutes: 60,
      },
    }

    const items = buildLibraryRecipeItems(detail, translate, label)
    expect(valueOf(items, 'Seeds')).toBe('So What — Miles Davis')
    expect(valueOf(items, 'Requested')).toBe('20 songs')
    expect(valueOf(items, 'Exclusions')).toBe('Untitled')
    expect(valueOf(items, 'Target length')).toBe('60 min')
    expect(String(valueOf(items, 'Filters'))).toContain('No live versions')
  })
})
