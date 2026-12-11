import { Track } from '@/domain/track/track.entity';
import { User } from '@/domain/user/user.entity';
import type {
  PlaybackDeviceDto,
  StartPlaybackRequest,
} from '@blendify/contracts';

export interface CreateProviderPlaylistInput {
  userId: string;
  name: string;
  description: string;
  isPublic?: boolean;
}

export interface ProviderPlaylist {
  id: string;
  url: string;
}

export interface PlaylistRemoteSnapshot {
  id: string;
  name: string;
  url: string;
  trackCount: number;
  totalDurationMs: number;
}

export interface MusicProviderPort {
  createPlaylist(input: CreateProviderPlaylistInput): Promise<ProviderPlaylist>;

  addTracksToPlaylist(playlistId: string, trackUris: string[]): Promise<void>;

  uploadPlaylistCover(playlistId: string, jpegBase64: string): Promise<void>;

  getPlaylistSnapshot(
    playlistId: string,
  ): Promise<PlaylistRemoteSnapshot | null>;

  getPlaylistTracks(playlistId: string): Promise<Track[] | null>;

  getPlaylistCovers(
    playlistIds: readonly string[],
    libraryPlaylistIds: readonly string[],
  ): Promise<ReadonlyMap<string, string>>;

  listLibraryPlaylistIds(): Promise<Set<string>>;

  updatePlaylistDetails(
    playlistId: string,
    details: { name?: string; description?: string; isPublic?: boolean },
  ): Promise<void>;

  deletePlaylist(playlistId: string): Promise<void>;

  listPlaybackDevices(): Promise<PlaybackDevice[]>;

  startPlayback(input: StartPlaybackInput): Promise<void>;

  getCurrentUser(accessToken?: string): Promise<User>;
}

export type PlaybackDevice = PlaybackDeviceDto;
export type StartPlaybackInput = StartPlaybackRequest;
