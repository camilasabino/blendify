import type { TrackArtist } from '@/domain/track/track.entity';
import type { SpotifyAlbumRelease } from './spotify-track-release';

interface SpotifyImage {
  url: string;
}

export interface SpotifyArtist {
  id: string;
  name: string;
  images?: SpotifyImage[];
  external_urls?: { spotify?: string };
}

export interface SpotifyTrack {
  id: string;
  name: string;
  duration_ms: number;
  popularity?: number;
  explicit?: boolean;
  uri: string;
  artists: { id: string; name: string }[];
  album?: SpotifyAlbumRelease & { name: string; images?: SpotifyImage[] };
  external_ids?: { isrc?: string | null };
  external_urls?: { spotify?: string | null };
}

export function isSpotifyArtist(value: unknown): value is SpotifyArtist {
  return isRecord(value) && isText(value.id) && isText(value.name);
}

export function isSpotifyTrack(value: unknown): value is SpotifyTrack {
  if (
    !isRecord(value) ||
    !isText(value.id) ||
    !isText(value.uri) ||
    !isText(value.name)
  ) {
    return false;
  }

  const credits: unknown = value.artists;
  // The primary credit is who the track gets attributed to, so it must be whole.
  return (
    Array.isArray(credits) &&
    credits.every(isRecord) &&
    isSpotifyArtist(credits[0])
  );
}

export type SearchPage<T> = { readable: T[]; unreadable: unknown[] };

/**
 * `null` when the response carries no result list at all. Spotify uses `null`
 * items as placeholders, so those are absent rather than unreadable.
 */
export function readSearchPage<T>(
  items: unknown,
  isReadable: (item: unknown) => item is T,
): SearchPage<T> | null {
  if (!Array.isArray(items)) {
    return null;
  }

  const page: SearchPage<T> = { readable: [], unreadable: [] };
  for (const item of items as unknown[]) {
    if (item === null) {
      continue;
    }
    if (isReadable(item)) {
      page.readable.push(item);
    } else {
      page.unreadable.push(item);
    }
  }
  return page;
}

export type RecordingCredits = {
  name: string;
  artists: readonly TrackArtist[];
};

export function readRecordingCredits(item: unknown): RecordingCredits[] {
  if (!isRecord(item) || !isText(item.name) || !Array.isArray(item.artists)) {
    return [];
  }
  return [{ name: item.name, artists: item.artists.filter(isSpotifyArtist) }];
}

function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === 'object' && value !== null;
}

function isText(value: unknown): value is string {
  return typeof value === 'string' && value.trim().length > 0;
}
