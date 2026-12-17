import {
  artistNamesMatch,
  normalizeArtistName,
} from '@/domain/artist/artist-name-match';
import type { Track } from '@/domain/track/track.entity';
import {
  trackTitlesMatch,
  trackTitlesMayCollide,
} from '@/domain/track/track-title-match';
import type { RecordingCredits } from './spotify-catalog-payload';

/**
 * Choose the best Spotify search hit for an artist+title resolve.
 * Never falls back to unrelated artists (e.g. Duffy → Stephen Duffy).
 */
export function pickResolvedTrack(
  candidates: Track[],
  artistName: string,
  trackName: string,
  options: {
    requireArtistNameMatch?: boolean;
    /** Never selectable, but their credits still count as homonym evidence. */
    unreadableRecordings?: readonly RecordingCredits[];
  } = {},
): Track | null {
  if (candidates.length === 0) {
    return null;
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
    return null;
  }
  if (!wantedTitle) {
    return null;
  }
  if (
    options.requireArtistNameMatch !== false &&
    isSharedByHomonyms(
      [...candidates, ...(options.unreadableRecordings ?? [])],
      artistName,
      trackName,
    )
  ) {
    return null;
  }
  const exact = pool.find(
    (track) => normalizeArtistName(track.name) === wantedTitle,
  );
  if (exact) {
    return exact;
  }
  return pool.find((track) => trackTitlesMatch(track.name, trackName)) ?? null;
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
