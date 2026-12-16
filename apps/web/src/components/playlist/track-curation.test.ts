import { describe, expect, it } from 'vitest'
import type { TrackDto } from '@melofuse/contracts'
import { jazzTrack } from '@/test/playlist-fixtures'
import {
  UNCURATED,
  bindCuration,
  canRemoveTrack,
  carriedOverRemovals,
  curatedTracks,
  curationKey,
  keptPositions,
  lastRemovedTrack,
  occurrenceKeys,
  removeTrack,
  totalDurationMs,
  trackSelectionOf,
  undoRemoval,
  type TrackCuration,
} from './track-curation'

function track(id: string, durationMs = 60_000): TrackDto {
  return { ...jazzTrack, id, name: `Song ${id}`, uri: `spotify:track:${id}`, durationMs }
}

const tracks = [track('a', 1_000), track('b', 2_000), track('c', 3_000), track('d', 4_000)]

function remove(curation: TrackCuration, position: number): TrackCuration {
  return removeTrack(tracks, curation, {
    position,
    trackId: tracks[position - 1].id,
  })
}

describe('track curation', () => {
  it('starts from the whole original result', () => {
    expect(curatedTracks(tracks, UNCURATED).map(({ track }) => track)).toEqual(tracks)
    expect(trackSelectionOf(tracks, UNCURATED)).toEqual([
      { position: 1, trackId: 'a' },
      { position: 2, trackId: 'b' },
      { position: 3, trackId: 'c' },
      { position: 4, trackId: 'd' },
    ])
  })

  it('removes several occurrences while keeping the relative order and effective totals', () => {
    const curation = remove(remove(UNCURATED, 3), 1)
    const kept = curatedTracks(tracks, curation).map(({ track }) => track)

    expect(kept.map(({ id }) => id)).toEqual(['b', 'd'])
    expect(totalDurationMs(kept)).toBe(6_000)
    expect(keptPositions(tracks, curation)).toEqual([2, 4])
    expect(trackSelectionOf(tracks, curation)).toEqual([
      { position: 2, trackId: 'b' },
      { position: 4, trackId: 'd' },
    ])
  })

  it('never removes the last remaining song', () => {
    const curation = remove(remove(remove(UNCURATED, 1), 2), 3)

    expect(canRemoveTrack(tracks, curation)).toBe(false)
    expect(remove(curation, 4)).toBe(curation)
    expect(curatedTracks(tracks, curation)).toHaveLength(1)
  })

  it('ignores repeated, foreign or stale removals', () => {
    const curation = remove(UNCURATED, 2)

    expect(remove(curation, 2)).toBe(curation)
    expect(removeTrack(tracks, curation, { position: 1, trackId: 'other' })).toBe(curation)
    expect(removeTrack(tracks, curation, { position: 9, trackId: 'a' })).toBe(curation)
  })

  it('undoes removals one at a time back to their original positions', () => {
    const curation = remove(remove(UNCURATED, 4), 2)

    expect(lastRemovedTrack(tracks, curation)?.id).toBe('b')
    const undone = undoRemoval(curation)
    expect(curatedTracks(tracks, undone).map(({ track }) => track.id)).toEqual(['a', 'b', 'c'])
    expect(undoRemoval(undoRemoval(undone))).toEqual(UNCURATED)
    expect(lastRemovedTrack(tracks, UNCURATED)).toBeNull()
  })

  it('tells repeated tracks apart by their occurrence', () => {
    const repeated = [track('a'), track('b'), track('a')]
    const curation = removeTrack(repeated, UNCURATED, { position: 3, trackId: 'a' })

    expect(trackSelectionOf(repeated, curation)).toEqual([
      { position: 1, trackId: 'a' },
      { position: 2, trackId: 'b' },
    ])
    expect(occurrenceKeys(repeated)).toEqual(['a#0', 'b#0', 'a#1'])
  })

  it('keeps a curation that still matches its result unchanged', () => {
    const curation = remove(UNCURATED, 2)

    expect(bindCuration(tracks, curation)).toBe(curation)
  })

  it('carries removed songs over to a new result by identity and drops the rest', () => {
    const curation = remove(remove(UNCURATED, 2), 4)
    const next = [track('x'), track('d'), track('a'), track('y')]

    expect(bindCuration(next, curation)).toEqual({
      removed: [{ position: 2, trackId: 'd' }],
    })
    expect(carriedOverRemovals(next, curation)).toBe(1)
  })

  it('never binds a curation that would empty the result', () => {
    const curation = remove(remove(UNCURATED, 1), 2)

    expect(bindCuration([track('a'), track('b')], curation)).toEqual({
      removed: [{ position: 1, trackId: 'a' }],
    })
  })

  it('derives an order-independent key for the kept selection', () => {
    expect(curationKey(remove(remove(UNCURATED, 3), 1))).toBe('1,3')
    expect(curationKey(UNCURATED)).toBe('')
  })
})
