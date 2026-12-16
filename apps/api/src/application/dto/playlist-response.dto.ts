import type {
  AiGeneratedPlaylist,
  GeneratedPlaylistDto,
  PlaylistDetail,
  PlaylistPublication,
  PlaylistSummary,
  TrackDto,
} from '@melofuse/contracts';
import { GeneratedPlaylist } from '@/domain/playlist/generated-playlist';
import { Playlist } from '@/domain/playlist/playlist.entity';
import { Track } from '@/domain/track/track.entity';
import { ArtistId } from '@/domain/value-objects/artist-id.vo';
import { TrackId } from '@/domain/value-objects/track-id.vo';
import type { PlaylistTransferOffer } from '@/application/services/playlist-transfer-tokens.service';

export function toTrackResponse(track: Track): TrackDto {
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
    artists: track.artists.map((artist) => ({ ...artist })),
    isrc: track.isrc,
    externalUrl: track.externalUrl,
    releaseDate: track.releaseDate,
    releaseDatePrecision: track.releaseDatePrecision,
    explicit: track.explicit,
  };
}

export function fromTrackResponse(track: TrackDto): Track {
  return Track.create({
    id: TrackId.create(track.id),
    name: track.name,
    artistId: ArtistId.create(track.artistId),
    artistName: track.artistName,
    durationMs: track.durationMs,
    popularity: track.popularity,
    uri: track.uri,
    albumName: track.albumName,
    albumImageUrl: track.albumImageUrl ?? undefined,
    artists: track.artists,
    isrc: track.isrc,
    externalUrl: track.externalUrl,
    releaseDate: track.releaseDate,
    releaseDatePrecision: track.releaseDatePrecision,
    explicit: track.explicit,
  });
}

export function toPlaylistPublication(playlist: Playlist): PlaylistPublication {
  return {
    state: playlist.availability,
    spotifyUrl: playlist.spotifyUrl ?? null,
    checkedAt: playlist.availabilityCheckedAt?.toISOString() ?? null,
  };
}

export function toPlaylistSummary(playlist: Playlist): PlaylistSummary {
  return {
    id: playlist.id,
    name: playlist.name.getValue(),
    kind: playlist.kind,
    seedCount: playlist.seeds.length,
    trackCount: playlist.trackCount,
    totalDurationMs: playlist.totalDurationMs,
    hasCover: playlist.hasCover,
    createdAt: playlist.createdAt.toISOString(),
    publication: toPlaylistPublication(playlist),
  };
}

export function toPlaylistDetail(playlist: Playlist): PlaylistDetail {
  return {
    ...toPlaylistSummary(playlist),
    description: playlist.description,
    generation: playlist.generation,
  };
}

export function toGeneratedPlaylistPreview(
  playlist: GeneratedPlaylist,
): AiGeneratedPlaylist {
  return {
    name: playlist.name,
    description: playlist.description,
    seeds: [...playlist.seeds],
    tracks: playlist.tracks.map(toTrackResponse),
    ...(playlist.coverArtwork
      ? { coverArtwork: { ...playlist.coverArtwork } }
      : {}),
  };
}

export function toGeneratedPlaylistResponse(
  playlist: GeneratedPlaylist,
  transfer: PlaylistTransferOffer | null,
): GeneratedPlaylistDto {
  return {
    ...toGeneratedPlaylistPreview(playlist),
    generation: playlist.generation,
    transfer: transfer
      ? { token: transfer.token, expiresAt: transfer.expiresAt.toISOString() }
      : null,
  };
}
