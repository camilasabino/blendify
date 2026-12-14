import { Inject, Injectable } from '@nestjs/common';
import { BusinessRuleError } from '@/domain/errors/business-rule.error';
import {
  PLAYLIST_REPOSITORY,
  type PlaylistRepositoryPort,
} from '@/domain/repositories/playlist.repository.port';

@Injectable()
export class GetPlaylistCoverUseCase {
  constructor(
    @Inject(PLAYLIST_REPOSITORY)
    private readonly playlists: PlaylistRepositoryPort,
  ) {}

  async execute(userId: string, playlistId: string): Promise<Buffer> {
    const image = await this.playlists.findCover(userId, playlistId);
    if (!image) {
      throw BusinessRuleError.playlistNotFound(playlistId);
    }
    return image;
  }
}
