import {
  artistNamesMatch,
  artistRejectionCause,
  normalizeArtistName,
} from '@/domain/artist/artist-name-match';
import type { Track } from '@/domain/track/track.entity';
import {
  trackTitlesMatch,
  trackTitlesMayCollide,
} from '@/domain/track/track-title-match';
import type { RecordingCredits } from './spotify-catalog-payload';

export type TrackMissCause =
  | 'no_results'
  | 'artist_mismatch'
  | 'artist_script_mismatch'
  | 'homonyms'
  | 'title_mismatch';

export type TrackPick =
  { track: Track; miss?: never } | { track: null; miss: TrackMissCause };

type PickOptions = {
  requireArtistNameMatch?: boolean;
  /** Never selectable, but their credits still count as homonym evidence. */
  unreadableRecordings?: readonly RecordingCredits[];
};

/**
 * Choose the best Spotify search hit for an artist+title resolve.
 * Never falls back to unrelated artists (e.g. Duffy → Stephen Duffy).
 */
export function matchResolvedTrack(
  candidates: Track[],
  artistName: string,
  trackName: string,
  options: PickOptions = {},
): TrackPick {
  if (candidates.length === 0) {
    return { track: null, miss: 'no_results' };
  }
  const wantedTitle = normalizeArtistName(trackName);
  const artistMatched = candidates.filter((track) =>
    artistNamesMatch(track.artistName, artistName),
  );
  let pool: Track[];
  if (artistMatched.length > 0) {
    pool = artistMatched;
  } else if (options.requireArtistNameMatch === false) {
    pool = candidates;
  } else {
    pool = [];
  }
  if (pool.length === 0) {
    return { track: null, miss: artistMissCause(candidates, artistName) };
  }
  if (!wantedTitle) {
    return { track: null, miss: 'title_mismatch' };
  }
  if (
    options.requireArtistNameMatch !== false &&
    isSharedByHomonyms(
      [...candidates, ...(options.unreadableRecordings ?? [])],
      artistName,
      trackName,
    )
  ) {
    return { track: null, miss: 'homonyms' };
  }
  const exact = pool.find(
    (track) => normalizeArtistName(track.name) === wantedTitle,
  );
  const picked =
    exact ?? pool.find((track) => trackTitlesMatch(track.name, trackName));
  return picked ? { track: picked } : { track: null, miss: 'title_mismatch' };
}

export function pickResolvedTrack(
  candidates: Track[],
  artistName: string,
  trackName: string,
  options: PickOptions = {},
): Track | null {
  return matchResolvedTrack(candidates, artistName, trackName, options).track;
}

function artistMissCause(
  candidates: Track[],
  artistName: string,
): TrackMissCause {
  const cause = artistRejectionCause(
    artistName,
    candidates.map((track) => track.artistName),
  );
  return cause === 'script_mismatch'
    ? 'artist_script_mismatch'
    : 'artist_mismatch';
}

function isSharedByHomonyms(
  candidates: readonly RecordingCredits[],
  artistName: string,
  trackName: string,
): boolean {
  const ids = new Set<string>();
  for (const track of candidates) {
    if (!trackTitlesMayCollide(track.name, trackName)) {
      continue;
    }
    for (const artist of track.artists) {
      if (artist.id && artistNamesMatch(artist.name, artistName)) {
        ids.add(artist.id);
      }
    }
  }
  return ids.size > 1;
}
