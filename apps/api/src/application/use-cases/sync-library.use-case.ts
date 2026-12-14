import { Inject, Injectable, Logger } from '@nestjs/common';
import {
  MUSIC_PROVIDER_FACTORY,
  type MusicProviderFactoryPort,
} from '@/domain/repositories/music-provider.factory.port';
import type { MusicProviderPort } from '@/domain/repositories/music-provider.port';
import {
  PLAYLIST_REPOSITORY,
  PlaylistRepositoryPort,
} from '@/domain/repositories/playlist.repository.port';
import { Playlist } from '@/domain/playlist/playlist.entity';
import { isSpotifyQuotaError } from '@/domain/genre/catalog-resolve';
import type { LibrarySyncResult } from '@blendify/contracts';

@Injectable()
export class SyncLibraryUseCase {
  private readonly logger = new Logger(SyncLibraryUseCase.name);

  constructor(
    @Inject(PLAYLIST_REPOSITORY)
    private readonly playlists: PlaylistRepositoryPort,
    @Inject(MUSIC_PROVIDER_FACTORY)
    private readonly providers: MusicProviderFactoryPort,
  ) {}

  async execute(userId: string): Promise<LibrarySyncResult> {
    const library = await this.playlists.listLibrary(userId, {});
    const provider = this.providers.forUser(userId);
    const libraryIds = await this.fetchLibraryPlaylistIds(provider);

    for (const playlist of library) {
      await this.syncPlaylist(playlist, provider, libraryIds);
    }

    return {
      checkedCount: library.length,
      removedCount: 0,
    };
  }

  private async fetchLibraryPlaylistIds(
    provider: MusicProviderPort,
  ): Promise<Set<string> | null> {
    try {
      return await provider.listLibraryPlaylistIds();
    } catch (error) {
      if (isSpotifyQuotaError(error)) {
        throw error;
      }
      this.logger.warn(
        `Could not list Spotify library playlists: ${
          error instanceof Error ? error.message : String(error)
        }`,
      );
      return null;
    }
  }

  private async syncPlaylist(
    playlist: Playlist,
    provider: MusicProviderPort,
    libraryIds: Set<string> | null,
  ): Promise<void> {
    if (!playlist.spotifyId) {
      return;
    }

    try {
      await this.syncCompletedPlaylist(playlist, provider, libraryIds);
    } catch (error) {
      if (isSpotifyQuotaError(error)) {
        throw error;
      }
      const message = error instanceof Error ? error.message : String(error);
      this.logger.warn(`Sync failed for playlist ${playlist.id}: ${message}`);
    }
  }

  private async syncCompletedPlaylist(
    playlist: Playlist,
    provider: MusicProviderPort,
    libraryIds: Set<string> | null,
  ): Promise<void> {
    const spotifyId = playlist.spotifyId;
    if (!spotifyId) {
      return;
    }
    const remote = await provider.getPlaylistSnapshot(spotifyId);
    if (!remote?.url || remote.url === playlist.spotifyUrl) {
      return;
    }
    if (libraryIds !== null && !libraryIds.has(spotifyId)) {
      return;
    }

    playlist.refreshPublicationUrl(remote.url);
    await this.playlists.save(playlist);
  }
}
