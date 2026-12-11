import { Inject, Injectable } from '@nestjs/common';
import type { PlaylistDetail } from '@blendify/contracts';
import { BusinessRuleError } from '@/domain/errors/business-rule.error';
import {
  MUSIC_PROVIDER_FACTORY,
  type MusicProviderFactoryPort,
} from '@/domain/repositories/music-provider.factory.port';
import {
  PLAYLIST_REPOSITORY,
  type PlaylistRepositoryPort,
} from '@/domain/repositories/playlist.repository.port';
import type { Playlist } from '@/domain/playlist/playlist.entity';
import type { Track } from '@/domain/track/track.entity';
import { toPlaylistDetail } from '@/application/dto/playlist-response.dto';

@Injectable()
export class GetPlaylistDetailUseCase {
  constructor(
    @Inject(PLAYLIST_REPOSITORY)
    private readonly playlists: PlaylistRepositoryPort,
    @Inject(MUSIC_PROVIDER_FACTORY)
    private readonly providers: MusicProviderFactoryPort,
  ) {}

  async execute(userId: string, playlistId: string): Promise<PlaylistDetail> {
    const playlist = await this.playlists.findById(playlistId);
    if (playlist?.userId !== userId) {
      throw BusinessRuleError.playlistNotFound(playlistId);
    }
    return toPlaylistDetail(playlist, await this.tracksOf(playlist));
  }

  private async tracksOf(playlist: Playlist): Promise<readonly Track[]> {
    if (!playlist.spotifyId) {
      return [];
    }
    const tracks = await this.providers
      .forUser(playlist.userId)
      .getPlaylistTracks(playlist.spotifyId);
    if (!tracks) {
      throw BusinessRuleError.spotifyPlaylistUnavailable(playlist.id);
    }
    return tracks;
  }
}
