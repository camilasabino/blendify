import { Inject, Injectable, Logger } from '@nestjs/common';
import type { BulkLibraryAction, BulkLibraryResult } from '@melofuse/contracts';
import {
  PLAYLIST_REPOSITORY,
  PlaylistRepositoryPort,
} from '@/domain/repositories/playlist.repository.port';
import { RemovePlaylistFromLibraryUseCase } from './remove-playlist-from-library.use-case';
import { RemovePublicationUseCase } from './remove-publication.use-case';
import {
  classifyAvailabilityFailure,
  stopsRemoteChecks,
} from '@/application/services/availability-failure';

@Injectable()
export class BulkLibraryUseCase {
  private readonly logger = new Logger(BulkLibraryUseCase.name);

  constructor(
    @Inject(PLAYLIST_REPOSITORY)
    private readonly playlists: PlaylistRepositoryPort,
    private readonly removeLocal: RemovePlaylistFromLibraryUseCase,
    private readonly removePublication: RemovePublicationUseCase,
  ) {}

  async execute(
    userId: string,
    action: BulkLibraryAction,
    playlistIds: string[],
  ): Promise<BulkLibraryResult> {
    const owned = await this.playlists.listLibrary(userId, { playlistIds });
    const ownedIds = new Set(owned.map((playlist) => playlist.id));
    let affected = 0;
    let failed = playlistIds.filter((id) => !ownedIds.has(id)).length;

    if (action === 'remove_from_melofuse') {
      for (const playlist of owned) {
        try {
          await this.removeLocal.execute(userId, playlist.id);
          affected += 1;
        } catch (error) {
          failed += 1;
          this.logger.warn(
            `remove_from_melofuse failed for ${playlist.id}: ${messageOf(error)}`,
          );
        }
      }
      return { action, affected, failed };
    }

    let stopped = false;
    for (const playlist of owned) {
      if (stopped) {
        failed += 1;
        continue;
      }
      try {
        await this.removePublication.execute(userId, playlist.id);
        affected += 1;
      } catch (error) {
        failed += 1;
        this.logger.warn(
          `remove_from_spotify failed for ${playlist.id}: ${messageOf(error)}`,
        );
        const classified = classifyAvailabilityFailure(error);
        if (stopsRemoteChecks(classified)) {
          stopped = true;
        }
      }
    }

    return { action, affected, failed };
  }
}

function messageOf(error: unknown): string {
  return error instanceof Error ? error.message : String(error);
}
