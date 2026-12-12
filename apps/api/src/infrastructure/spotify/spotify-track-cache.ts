import { readTrackPopularity } from '@/domain/track/track-popularity';
import { Track, type TrackArtist } from '@/domain/track/track.entity';
import { ArtistId } from '@/domain/value-objects/artist-id.vo';
import { TrackId } from '@/domain/value-objects/track-id.vo';
import type { ReleaseDatePrecision } from '@blendify/contracts';
import { readExplicit } from '@/domain/track/track-explicit';

export type CachedTrack = {
  id: string;
  name: string;
  artistId: string;
  artistName: string;
  durationMs: number;
  popularity: number | null;
  uri: string;
  albumName?: string;
  albumImageUrl?: string;
  artists?: TrackArtist[];
  isrc?: string;
  externalUrl?: string;
  releaseDate?: string;
  releaseDatePrecision?: ReleaseDatePrecision;
  explicit?: boolean;
};

export function serializeTrack(track: Track): CachedTrack {
  return {
    id: track.id.getValue(),
    name: track.name,
    artistId: track.artistId.getValue(),
    artistName: track.artistName,
    durationMs: track.durationMs,
    popularity: track.popularity,
    uri: track.uri,
    albumName: track.albumName,
    albumImageUrl: track.albumImageUrl,
    artists: [...track.artists],
    isrc: track.isrc,
    externalUrl: track.externalUrl,
    releaseDate: track.releaseDate,
    releaseDatePrecision: track.releaseDatePrecision,
    explicit: track.explicit,
  };
}

export function hydrateTrack(track: CachedTrack): Track {
  return Track.create({
    id: TrackId.create(track.id),
    name: track.name,
    artistId: ArtistId.create(track.artistId),
    artistName: track.artistName,
    durationMs: track.durationMs,
    popularity: readTrackPopularity(track.popularity),
    uri: track.uri,
    albumName: track.albumName,
    albumImageUrl: track.albumImageUrl,
    artists: track.artists,
    isrc: track.isrc,
    externalUrl: track.externalUrl,
    releaseDate: track.releaseDate,
    releaseDatePrecision: track.releaseDatePrecision,
    explicit: readExplicit(track.explicit),
  });
}
