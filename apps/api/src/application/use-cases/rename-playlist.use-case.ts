import { Inject, Injectable } from '@nestjs/common';
import type { PlaylistSummary } from '@blendify/contracts';
import { BusinessRuleError } from '@/domain/errors/business-rule.error';
import {
  PLAYLIST_REPOSITORY,
  PlaylistRepositoryPort,
} from '@/domain/repositories/playlist.repository.port';

@Injectable()
export class RenamePlaylistUseCase {
  constructor(
    @Inject(PLAYLIST_REPOSITORY)
    private readonly playlists: PlaylistRepositoryPort,
  ) {}

  async execute(
    userId: string,
    playlistId: string,
    _name: string,
  ): Promise<PlaylistSummary> {
    const playlist = await this.playlists.findById(playlistId);
    if (playlist?.userId !== userId) {
      throw BusinessRuleError.playlistNotFound(playlistId);
    }

    throw new BusinessRuleError(
      'The original playlist name cannot be changed.',
      'PLAYLIST_NAME_IMMUTABLE',
    );
  }
}
