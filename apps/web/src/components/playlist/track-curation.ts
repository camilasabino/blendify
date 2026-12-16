import type {
  TrackDto,
  TrackOccurrence,
  TrackSelection,
} from '@blendify/contracts'

export type TrackCuration = Readonly<{ removed: readonly TrackOccurrence[] }>

export type CuratedTrack = Readonly<{
  track: TrackDto
  occurrence: TrackOccurrence
}>

export const UNCURATED: TrackCuration = { removed: [] }

function occurrenceAt(tracks: readonly TrackDto[], index: number): TrackOccurrence {
  return { position: index + 1, trackId: tracks[index].id }
}

function sameOccurrence(left: TrackOccurrence, right: TrackOccurrence): boolean {
  return left.position === right.position && left.trackId === right.trackId
}

function boundPosition(
  tracks: readonly TrackDto[],
  removed: TrackOccurrence,
  taken: ReadonlySet<number>,
): number | null {
  const { position, trackId } = removed
  if (tracks[position - 1]?.id === trackId && !taken.has(position)) {
    return position
  }
  const index = tracks.findIndex(
    (track, candidate) => track.id === trackId && !taken.has(candidate + 1),
  )
  return index === -1 ? null : index + 1
}

export function bindCuration(
  tracks: readonly TrackDto[],
  curation: TrackCuration,
): TrackCuration {
  const taken = new Set<number>()
  const removed: TrackOccurrence[] = []
  for (const occurrence of curation.removed) {
    const position = boundPosition(tracks, occurrence, taken)
    if (position === null || taken.size + 1 >= tracks.length) {
      continue
    }
    taken.add(position)
    removed.push({ position, trackId: occurrence.trackId })
  }

  const unchanged =
    removed.length === curation.removed.length &&
    removed.every((occurrence, index) =>
      sameOccurrence(occurrence, curation.removed[index]),
    )
  return unchanged ? curation : { removed }
}

export function curationAt(
  tracks: readonly TrackDto[],
  positions: readonly number[],
): TrackCuration {
  const removed = positions.flatMap((position) => {
    const track = tracks[position - 1]
    return track ? [{ position, trackId: track.id }] : []
  })
  return bindCuration(tracks, { removed })
}

export function curationKeeping(
  tracks: readonly TrackDto[],
  positions: readonly number[] | undefined,
): TrackCuration {
  if (positions === undefined) {
    return UNCURATED
  }
  const kept = new Set(positions)
  return curationAt(
    tracks,
    tracks.flatMap((_, index) => (kept.has(index + 1) ? [] : [index + 1])),
  )
}

export function removedPositions(curation: TrackCuration): number[] {
  return curation.removed.map(({ position }) => position)
}

export function curatedTracks(
  tracks: readonly TrackDto[],
  curation: TrackCuration,
): CuratedTrack[] {
  const removed = new Set(curation.removed.map(({ position }) => position))
  return tracks.flatMap((track, index) =>
    removed.has(index + 1) ? [] : [{ track, occurrence: occurrenceAt(tracks, index) }],
  )
}

export function canRemoveTrack(
  tracks: readonly TrackDto[],
  curation: TrackCuration,
): boolean {
  return tracks.length - curation.removed.length > 1
}

export function removeTrack(
  tracks: readonly TrackDto[],
  curation: TrackCuration,
  occurrence: TrackOccurrence,
): TrackCuration {
  const isCurrentTrack = tracks[occurrence.position - 1]?.id === occurrence.trackId
  const isRemoved = curation.removed.some(
    ({ position }) => position === occurrence.position,
  )
  if (!isCurrentTrack || isRemoved || !canRemoveTrack(tracks, curation)) {
    return curation
  }
  return { removed: [...curation.removed, occurrence] }
}

export function undoRemoval(curation: TrackCuration): TrackCuration {
  return curation.removed.length === 0
    ? curation
    : { removed: curation.removed.slice(0, -1) }
}

export function lastRemovedTrack(
  tracks: readonly TrackDto[],
  curation: TrackCuration,
): TrackDto | null {
  const last = curation.removed.at(-1)
  return last ? (tracks[last.position - 1] ?? null) : null
}

export function trackSelectionOf(
  tracks: readonly TrackDto[],
  curation: TrackCuration,
): TrackSelection {
  return curatedTracks(tracks, curation).map(({ occurrence }) => occurrence)
}

export function keptPositions(
  tracks: readonly TrackDto[],
  curation: TrackCuration,
): number[] {
  return trackSelectionOf(tracks, curation).map(({ position }) => position)
}

export function curationKey(curation: TrackCuration): string {
  return curation.removed
    .map(({ position }) => position)
    .sort((left, right) => left - right)
    .join(',')
}

export function carriedOverRemovals(
  nextTracks: readonly TrackDto[],
  curation: TrackCuration,
): number {
  return bindCuration(nextTracks, curation).removed.length
}

export function totalDurationMs(tracks: readonly TrackDto[]): number {
  return tracks.reduce((total, track) => total + track.durationMs, 0)
}

export function resultFingerprint(tracks: readonly TrackDto[]): string {
  let hash = 0x811c9dc5
  for (const character of occurrenceKeys(tracks).join('|')) {
    hash ^= character.charCodeAt(0)
    hash = Math.imul(hash, 0x01000193) >>> 0
  }
  return hash.toString(16).padStart(8, '0')
}

export function occurrenceKeys(tracks: readonly TrackDto[]): string[] {
  const seen = new Map<string, number>()
  return tracks.map((track) => {
    const nth = seen.get(track.id) ?? 0
    seen.set(track.id, nth + 1)
    return `${track.id}#${nth}`
  })
}
