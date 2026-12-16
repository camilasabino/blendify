import { Inject, Injectable } from '@nestjs/common';
import {
  PLAYLIST_REPOSITORY,
  PlaylistRepositoryPort,
} from '@/domain/repositories/playlist.repository.port';
import { toPlaylistSummary } from '@/application/dto/playlist-response.dto';
import type { PlaylistLibraryPage } from '@melofuse/contracts';

@Injectable()
export class ListLibraryPlaylistsUseCase {
  constructor(
    @Inject(PLAYLIST_REPOSITORY)
    private readonly playlists: PlaylistRepositoryPort,
  ) {}

  async execute(
    userId: string,
    options: {
      limit?: number;
      offset?: number;
      q?: string;
    } = {},
  ): Promise<PlaylistLibraryPage> {
    const limit = Math.min(Math.max(options.limit ?? 5, 1), 50);
    const offset = Math.max(options.offset ?? 0, 0);
    const q = options.q?.trim() || undefined;

    const page = await this.playlists.listLibraryPage(userId, {
      limit,
      offset,
      q,
    });

    return {
      playlists: page.items.map(toPlaylistSummary),
      total: page.total,
      limit,
      offset,
    };
  }
}
