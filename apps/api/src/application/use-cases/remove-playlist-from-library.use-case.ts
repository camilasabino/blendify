import { Inject, Injectable } from '@nestjs/common';
import { BusinessRuleError } from '@/domain/errors/business-rule.error';
import {
  PLAYLIST_REPOSITORY,
  PlaylistRepositoryPort,
} from '@/domain/repositories/playlist.repository.port';

@Injectable()
export class RemovePlaylistFromLibraryUseCase {
  constructor(
    @Inject(PLAYLIST_REPOSITORY)
    private readonly playlists: PlaylistRepositoryPort,
  ) {}

  async execute(userId: string, playlistId: string): Promise<void> {
    const playlist = await this.playlists.findById(playlistId);
    if (playlist?.userId !== userId) {
      throw BusinessRuleError.playlistNotFound(playlistId);
    }
    await this.playlists.delete(playlistId);
  }
}
