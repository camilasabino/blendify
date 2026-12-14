import { Inject, Injectable } from '@nestjs/common';
import type { PlaylistPublication } from '@blendify/contracts';
import { BusinessRuleError } from '@/domain/errors/business-rule.error';
import { Playlist } from '@/domain/playlist/playlist.entity';
import {
  MUSIC_PROVIDER_FACTORY,
  type MusicProviderFactoryPort,
} from '@/domain/repositories/music-provider.factory.port';
import {
  PLAYLIST_REPOSITORY,
  PlaylistRepositoryPort,
} from '@/domain/repositories/playlist.repository.port';
import { toPlaylistPublication } from '@/application/dto/playlist-response.dto';

@Injectable()
export class RemovePublicationUseCase {
  constructor(
    @Inject(PLAYLIST_REPOSITORY)
    private readonly playlists: PlaylistRepositoryPort,
    @Inject(MUSIC_PROVIDER_FACTORY)
    private readonly providers: MusicProviderFactoryPort,
  ) {}

  async execute(
    userId: string,
    playlistId: string,
  ): Promise<PlaylistPublication> {
    const playlist = await this.requireOwned(userId, playlistId);
    if (!playlist.spotifyId) {
      throw BusinessRuleError.playlistNotFound(playlistId);
    }
    if (
      playlist.availability === 'absent' ||
      playlist.availability === 'not_found'
    ) {
      return toPlaylistPublication(playlist);
    }

    const removal = await this.providers
      .forUser(userId)
      .removeFromLibrary(playlist.spotifyId);
    playlist.recordPublication({
      state: removal === 'missing' ? 'not_found' : 'absent',
      checkedAt: new Date(),
    });
    const applied = await this.playlists.applyPublicationEvidence(playlist);
    if (applied) {
      return toPlaylistPublication(playlist);
    }

    const current = await this.playlists.findById(playlist.id);
    if (current?.userId !== userId) {
      throw BusinessRuleError.playlistNotFound(playlistId);
    }
    return toPlaylistPublication(current);
  }

  private async requireOwned(
    userId: string,
    playlistId: string,
  ): Promise<Playlist> {
    const playlist = await this.playlists.findById(playlistId);
    if (playlist?.userId !== userId) {
      throw BusinessRuleError.playlistNotFound(playlistId);
    }
    return playlist;
  }
}
