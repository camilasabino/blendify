import { describe, expect, it } from 'vitest'
import type { PlaylistGeneration } from '@melofuse/contracts'
import {
  artistWithArtwork,
  artistsWithArtwork,
  discoverDraftFromRecipe,
  discoverTrackRequestSeed,
  mixDraftFromRecipe,
  omittedSeedNames,
  recipeConstraintPayload,
  reusePath,
  reuseSurface,
  trackWithArtwork,
} from '@/lib/recipe-reuse'

const filters = {
  region: null,
  femaleVocals: false,
  releaseRange: { fromYear: 1990, toYear: 1999 },
  excludeLive: true,
} as const

function artistMix(): PlaylistGeneration {
  return {
    version: 2,
    kind: 'artist_mix',
    tracksPerSeed: 8,
    seeds: [
      { id: 'sade', name: 'Sade' },
      { id: 'missing', name: 'Missing Artist' },
    ],
    filters,
    popularity: 'rarities',
    orderMode: 'artist',
    exclusions: {
      artists: ['Radiohead'],
      tracks: [{ title: 'Creep', artist: null }],
    },
    targetDurationMinutes: 45,
  }
}

describe('recipe reuse drafts', () => {
  it('maps each kind onto Mix or Discover, including an AI-shaped recipe', () => {
    expect(reuseSurface('artist_mix')).toBe('mix')
    expect(reuseSurface('genre_mix')).toBe('mix')
    expect(reuseSurface('discover_artist')).toBe('discover')
    expect(reuseSurface('discover_track')).toBe('discover')
    expect(reusePath('discover_track', 'pl/1')).toBe(
      '/create/discover?reuse=pl%2F1',
    )
  })

  it('keeps tracks per seed, filters, and duration distinct from a total count', () => {
    const draft = mixDraftFromRecipe(artistMix(), [])

    expect(draft).toMatchObject({
      mode: 'artists',
      tracksPerArtist: 8,
      tracksPerGenre: 25,
      popularity: 'rarities',
      orderMode: 'artist',
      targetDurationMinutes: 45,
      filters: {
        region: null,
        femaleVocals: false,
        excludeLive: true,
        releaseRange: { fromYear: 1990, toYear: 1999 },
      },
    })
    expect(draft?.artists).toEqual([
      { id: 'sade', name: 'Sade', imageUrl: null },
      { id: 'missing', name: 'Missing Artist', imageUrl: null },
    ])
    expect(recipeConstraintPayload(draft!.exclusions, draft!.targetDurationMinutes))
      .toEqual({
        exclusions: {
          artists: ['Radiohead'],
          tracks: [{ title: 'Creep', artist: null }],
        },
        targetDurationMinutes: 45,
      })
  })

  it('shows an unknown genre by its saved name and leaves it out of the valid seeds', () => {
    const draft = mixDraftFromRecipe(
      {
        version: 2,
        kind: 'genre_mix',
        tracksPerSeed: 30,
        seeds: [
          { id: 'jazz', name: 'Jazz' },
          { id: 'jazz-old', name: 'Jazz' },
          { id: 'gone', name: 'Shoegaze' },
        ],
        filters: {
          region: 'brazilian',
          femaleVocals: true,
          releaseRange: null,
          excludeLive: false,
        },
        popularity: 'balanced',
        orderMode: 'title',
        exclusions: { artists: [], tracks: [] },
        targetDurationMinutes: null,
      },
      [{ id: 'jazz', name: 'Jazz', labels: { es: 'Jazz' } }],
    )

    expect(draft?.genres).toEqual([{ id: 'jazz', name: 'Jazz', labels: { es: 'Jazz' } }])
    expect(draft?.unavailableGenres).toEqual([
      { id: 'jazz-old', name: 'Jazz' },
      { id: 'gone', name: 'Shoegaze' },
    ])
    expect(draft?.tracksPerGenre).toBe(30)
    expect(draft?.tracksPerArtist).toBe(10)
    expect(draft?.filters.femaleVocals).toBe(true)
    expect(draft?.filters.region).toBe('brazilian')
  })

  it('hydrates a discover song from the stored id and names without inventing a full track', () => {
    const draft = discoverDraftFromRecipe({
      version: 2,
      kind: 'discover_track',
      targetTrackCount: 42,
      seed: {
        id: 'track-1',
        name: 'Smooth Operator',
        artistId: 'sade',
        artistName: 'Sade',
      },
      filters: {
        region: null,
        femaleVocals: false,
        releaseRange: null,
        excludeLive: false,
      },
      popularity: 'popular',
      orderMode: 'random',
      exclusions: { artists: ['Daft Punk'], tracks: [] },
      targetDurationMinutes: 0,
    })

    expect(draft?.seedMode).toBe('track')
    expect(draft?.targetTrackCount).toBe(42)
    expect(draft?.targetDurationMinutes).toBeNull()
    expect(draft?.track).toEqual({
      id: 'track-1',
      name: 'Smooth Operator',
      artistId: 'sade',
      artistName: 'Sade',
      albumImageUrl: null,
    })
    expect(discoverTrackRequestSeed(draft!.track!)).toEqual({
      id: 'track-1',
      name: 'Smooth Operator',
      artistId: 'sade',
      artistName: 'Sade',
      albumImageUrl: null,
    })
    expect(omittedSeedNames(
      [{ id: 'track-1', name: 'Smooth Operator' }],
      ['other'],
    )).toEqual(['Smooth Operator'])
  })
})

describe('discover track request seed', () => {
  it('keeps the selected track identity and its snapshot', () => {
    const selected = {
      id: 'track-1',
      name: 'Smooth Operator',
      artistId: 'sade',
      artistName: 'Sade',
      albumImageUrl: null,
      uri: 'spotify:track:track-1',
      durationMs: 250_000,
      popularity: 70,
    }

    expect(discoverTrackRequestSeed(selected)).toEqual(selected)
  })
})

describe('recipe artwork overlay', () => {
  const sade = { id: 'sade', name: 'Sade', imageUrl: null as string | null }
  const portrait = 'https://i.scdn.co/image/sade'

  it('adds an https image without changing the saved seed', () => {
    const shown = artistWithArtwork(sade, { sade: portrait, other: 'https://i.scdn.co/image/other' })

    expect(shown).toEqual({ id: 'sade', name: 'Sade', imageUrl: portrait })
    expect(sade).toEqual({ id: 'sade', name: 'Sade', imageUrl: null })
    expect(artistWithArtwork(sade, { sade: 'http://images.example/sade' })).toBe(sade)
  })

  it('does not restore a seed that is no longer selected', () => {
    const shown = artistsWithArtwork(
      [{ id: 'prince', name: 'Prince', imageUrl: null }],
      { sade: portrait, prince: 'https://i.scdn.co/image/prince' },
    )

    expect(shown).toEqual([
      { id: 'prince', name: 'Prince', imageUrl: 'https://i.scdn.co/image/prince' },
    ])
  })

  it('keeps a track name and artist when the album image arrives', () => {
    const track = {
      id: 'track-1',
      name: 'Smooth Operator',
      artistId: 'sade',
      artistName: 'Sade',
      albumImageUrl: null as string | null,
    }

    expect(trackWithArtwork(track, { 'track-1': 'https://i.scdn.co/image/diamond' })).toEqual({
      ...track,
      albumImageUrl: 'https://i.scdn.co/image/diamond',
    })
    expect(track.albumImageUrl).toBeNull()
  })
})
