import { Inject, Injectable } from '@nestjs/common';
import type {
  AvailabilityCheckResult,
  AvailabilityError,
} from '@blendify/contracts';
import { Playlist } from '@/domain/playlist/playlist.entity';
import {
  MUSIC_PROVIDER_FACTORY,
  type MusicProviderFactoryPort,
} from '@/domain/repositories/music-provider.factory.port';
import type { MusicProviderPort } from '@/domain/repositories/music-provider.port';
import {
  PLAYLIST_REPOSITORY,
  PlaylistRepositoryPort,
} from '@/domain/repositories/playlist.repository.port';
import {
  classifyAvailabilityFailure,
  stopsRemoteChecks,
} from '@/application/services/availability-failure';

const LIBRARY_PAGE_LIMIT = 200;

@Injectable()
export class CheckPublicationAvailabilityUseCase {
  constructor(
    @Inject(PLAYLIST_REPOSITORY)
    private readonly playlists: PlaylistRepositoryPort,
    @Inject(MUSIC_PROVIDER_FACTORY)
    private readonly providers: MusicProviderFactoryPort,
  ) {}

  async execute(userId: string): Promise<AvailabilityCheckResult> {
    const library = await this.playlists.listLibrary(userId, {});
    const publications = library.filter((playlist) =>
      Boolean(playlist.spotifyId),
    );
    if (publications.length === 0) {
      return counts(
        library.length,
        new Set(),
        new Set(),
        new Set(),
        true,
        null,
      );
    }

    const provider = this.providers.forUser(userId);
    const listing = await this.listLibrary(provider);
    const present = new Set<string>();
    for (const playlist of publications) {
      const spotifyId = playlist.spotifyId;
      if (!spotifyId) {
        continue;
      }
      const url = listing.urls.get(spotifyId);
      if (url === undefined) {
        continue;
      }
      playlist.recordPublication({
        state: 'available',
        checkedAt: new Date(),
        ...(url ? { spotifyUrl: url } : {}),
      });
      await this.playlists.save(playlist);
      present.add(playlist.id);
    }

    const absent = new Set<string>();
    const notFound = new Set<string>();
    let error = listing.error;
    if (listing.completed) {
      const probed = await this.probeMissing(
        provider,
        publications.filter((playlist) => !present.has(playlist.id)),
      );
      error = probed.error;
      for (const id of probed.absent) {
        absent.add(id);
      }
      for (const id of probed.notFound) {
        notFound.add(id);
      }
    }

    return counts(
      library.length,
      present,
      absent,
      notFound,
      listing.completed,
      error,
    );
  }

  private async listLibrary(provider: MusicProviderPort): Promise<{
    completed: boolean;
    urls: Map<string, string | null>;
    error: AvailabilityError | null;
  }> {
    const urls = new Map<string, string | null>();
    let offset = 0;

    for (let page = 0; page < LIBRARY_PAGE_LIMIT; page += 1) {
      let listed;
      try {
        listed = await provider.readLibraryPlaylistPage(offset);
      } catch (error) {
        return {
          completed: false,
          urls,
          error: classifyAvailabilityFailure(error),
        };
      }

      for (const item of listed.items) {
        urls.set(item.id, item.url);
      }
      offset += listed.limit;
      const reachedEnd =
        listed.next === null ||
        (listed.total !== null && offset >= listed.total);
      if (reachedEnd) {
        return { completed: true, urls, error: null };
      }
      if (listed.next === undefined) {
        return {
          completed: false,
          urls,
          error: { category: 'invalid_response' },
        };
      }
    }

    return { completed: false, urls, error: { category: 'incomplete' } };
  }

  private async probeMissing(
    provider: MusicProviderPort,
    missing: Playlist[],
  ): Promise<{
    absent: Set<string>;
    notFound: Set<string>;
    error: AvailabilityError | null;
  }> {
    const absent = new Set<string>();
    const notFound = new Set<string>();
    let error: AvailabilityError | null = null;
    let stopped = false;

    for (const playlist of missing) {
      const spotifyId = playlist.spotifyId;
      if (!spotifyId || stopped) {
        continue;
      }
      try {
        const presence = await provider.readPlaylistPresence(spotifyId);
        const state = presence === 'missing' ? 'not_found' : 'absent';
        playlist.recordPublication({ state, checkedAt: new Date() });
        await this.playlists.save(playlist);
        (state === 'not_found' ? notFound : absent).add(playlist.id);
      } catch (caught) {
        const classified = classifyAvailabilityFailure(caught);
        error =
          error === null || stopsRemoteChecks(classified) ? classified : error;
        stopped = stopsRemoteChecks(classified);
      }
    }

    return { absent, notFound, error };
  }
}

function counts(
  total: number,
  available: Set<string>,
  absent: Set<string>,
  notFound: Set<string>,
  completed: boolean,
  error: AvailabilityError | null,
): AvailabilityCheckResult {
  const availableCount = available.size;
  const absentCount = absent.size;
  const notFoundCount = notFound.size;
  const checkedCount = availableCount + absentCount + notFoundCount;
  return {
    completed,
    checkedCount,
    availableCount,
    absentCount,
    notFoundCount,
    unchangedCount: total - checkedCount,
    error,
  };
}
