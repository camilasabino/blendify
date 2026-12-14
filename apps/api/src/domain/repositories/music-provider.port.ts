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

export interface LibraryPlaylistReference {
  id: string;
  url: string | null;
}

export interface LibraryPlaylistPage {
  items: LibraryPlaylistReference[];
  next: string | null | undefined;
  total: number | null;
  limit: number;
}

export type PlaylistPresence = 'present' | 'missing';
export type LibraryRemoval = 'removed' | 'missing';

export interface MusicProviderPort {
  createPlaylist(input: CreateProviderPlaylistInput): Promise<ProviderPlaylist>;

  addTracksToPlaylist(playlistId: string, trackUris: string[]): Promise<void>;

  uploadPlaylistCover(playlistId: string, jpegBase64: string): Promise<void>;

  readLibraryPlaylistPage(offset: number): Promise<LibraryPlaylistPage>;

  readPlaylistPresence(playlistId: string): Promise<PlaylistPresence>;

  removeFromLibrary(playlistId: string): Promise<LibraryRemoval>;

  listPlaybackDevices(): Promise<PlaybackDevice[]>;

  startPlayback(input: StartPlaybackInput): Promise<void>;
}

export type PlaybackDevice = PlaybackDeviceDto;
export type StartPlaybackInput = StartPlaybackRequest;
