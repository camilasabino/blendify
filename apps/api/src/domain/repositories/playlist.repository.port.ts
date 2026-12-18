import { Playlist } from '@/domain/playlist/playlist.entity';

export const PLAYLIST_REPOSITORY = 'PLAYLIST_REPOSITORY' as const;

type PlaylistLibraryQuery = {
  limit: number;
  offset: number;
  q?: string;
};

type PlaylistLibraryResultPage = {
  items: Playlist[];
  total: number;
};

export type PlaylistLibraryFilter = {
  q?: string;
  playlistIds?: string[];
};

export interface PlaylistRepositoryPort {
  save(playlist: Playlist, cover?: Buffer): Promise<Playlist>;

  applyPublicationEvidence(playlist: Playlist): Promise<boolean>;

  findById(id: string): Promise<Playlist | null>;

  findCover(userId: string, playlistId: string): Promise<Buffer | null>;

  countByOwner(userId: string): Promise<number>;

  listLibrary(
    userId: string,
    filter: PlaylistLibraryFilter,
  ): Promise<Playlist[]>;

  listLibraryPage(
    userId: string,
    query: PlaylistLibraryQuery,
  ): Promise<PlaylistLibraryResultPage>;

  delete(id: string): Promise<void>;

  deleteMany(userId: string, ids: string[]): Promise<void>;
}
