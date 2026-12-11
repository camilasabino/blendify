import { Inject, Injectable } from '@nestjs/common';
import type { PlaylistCovers } from '@blendify/contracts';
import {
  MUSIC_PROVIDER_FACTORY,
  type MusicProviderFactoryPort,
} from '@/domain/repositories/music-provider.factory.port';
import {
  PLAYLIST_REPOSITORY,
  type PlaylistRepositoryPort,
} from '@/domain/repositories/playlist.repository.port';
import type { Playlist } from '@/domain/playlist/playlist.entity';

@Injectable()
export class GetPlaylistCoversUseCase {
  constructor(
    @Inject(PLAYLIST_REPOSITORY)
    private readonly playlists: PlaylistRepositoryPort,
    @Inject(MUSIC_PROVIDER_FACTORY)
    private readonly providers: MusicProviderFactoryPort,
  ) {}

  async execute(
    userId: string,
    playlistIds: string[],
  ): Promise<PlaylistCovers> {
    const library = await this.playlists.listLibrary(userId, {});
    const requested = new Set(playlistIds);
    const owned = library.filter((playlist) => requested.has(playlist.id));
    const spotifyIds = spotifyIdsOf(owned);
    if (spotifyIds.length === 0) {
      return { covers: {} };
    }

    const images = await this.providers
      .forUser(userId)
      .getPlaylistCovers(spotifyIds, spotifyIdsOf(library));
    return {
      covers: Object.fromEntries(
        owned.flatMap((playlist) => {
          const image = playlist.spotifyId && images.get(playlist.spotifyId);
          return image ? [[playlist.id, image]] : [];
        }),
      ),
    };
  }
}

function spotifyIdsOf(playlists: readonly Playlist[]): string[] {
  return playlists.flatMap((playlist) =>
    playlist.spotifyId ? [playlist.spotifyId] : [],
  );
}
