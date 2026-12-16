import { PopularityMode, TrackOrderMode } from '@melofuse/contracts';
import { BusinessRuleError } from '@/domain/errors/business-rule.error';
import { InvalidProviderResponseError } from '@/domain/errors/invalid-provider-response.error';
import { SpotifyProviderError } from '@/domain/errors/spotify-provider.error';
import { SpotifyReauthRequiredError } from '@/domain/errors/spotify-reauth-required.error';
import {
  Playlist,
  type PlaylistAvailability,
} from '@/domain/playlist/playlist.entity';
import type { MusicProviderFactoryPort } from '@/domain/repositories/music-provider.factory.port';
import type {
  LibraryPlaylistPage,
  MusicProviderPort,
} from '@/domain/repositories/music-provider.port';
import type { PlaylistRepositoryPort } from '@/domain/repositories/playlist.repository.port';
import { PlaylistName } from '@/domain/value-objects/playlist-name.vo';
import { CheckPublicationAvailabilityUseCase } from './check-publication-availability.use-case';

const PREVIOUS = new Date('2026-01-01T00:00:00.000Z');

function generation() {
  return {
    kind: 'artist_mix' as const,
    filters: {
      region: null,
      femaleVocals: false,
      releaseRange: null,
      excludeLive: false,
    },
    version: 2 as const,
    exclusions: { artists: [], tracks: [] },
    targetDurationMinutes: null,
    popularity: PopularityMode.BALANCED,
    orderMode: TrackOrderMode.ARTIST,
    tracksPerSeed: 10,
    seeds: [{ id: 'artist-1', name: 'Sade' }],
  };
}

function saved(input: {
  id: string;
  spotifyId?: string;
  availability?: PlaylistAvailability;
  url?: string;
}): Playlist {
  return Playlist.rehydrate({
    id: input.id,
    userId: 'user-1',
    name: PlaylistName.create('Evening mix'),
    description: 'original description',
    spotifyId: input.spotifyId,
    spotifyUrl: input.url ?? 'https://open.spotify.com/playlist/old',
    seeds: [{ type: 'artist', id: 'artist-1', name: 'Sade' }],
    generation: generation(),
    availability: input.availability ?? 'unknown',
    availabilityCheckedAt: PREVIOUS,
    hasCover: true,
    trackCount: 10,
    totalDurationMs: 1_000,
    createdAt: PREVIOUS,
    updatedAt: PREVIOUS,
  });
}

function page(
  items: Array<{ id: string; url?: string | null }>,
  options: { next?: string | null; total?: number | null; limit?: number } = {},
): LibraryPlaylistPage {
  return {
    items: items.map((item) => ({ id: item.id, url: item.url ?? null })),
    next: options.next ?? null,
    total: options.total === undefined ? items.length : options.total,
    limit: options.limit ?? 50,
  };
}

type PublicationSnapshot = {
  availability: PlaylistAvailability;
  checkedAt: Date | null;
  spotifyUrl?: string;
};

function snapshot(playlist: Playlist): PublicationSnapshot {
  return {
    availability: playlist.availability,
    checkedAt: playlist.availabilityCheckedAt,
    spotifyUrl: playlist.spotifyUrl,
  };
}

function harness(library: Playlist[], provider: Partial<MusicProviderPort>) {
  const stored = new Map(library.map((playlist) => [playlist.id, playlist]));
  const evidence = new Map(
    library.map((playlist) => [playlist.id, snapshot(playlist)]),
  );
  const repository = {
    listLibrary: jest.fn(() => [...stored.values()]),
    applyPublicationEvidence: jest.fn((playlist: Playlist) => {
      if (!stored.has(playlist.id)) {
        return false;
      }
      const previous = evidence.get(playlist.id);
      const next = playlist.availabilityCheckedAt;
      const stale =
        !previous ||
        !next ||
        (previous.checkedAt !== null &&
          previous.checkedAt.getTime() >= next.getTime());
      if (stale) {
        if (previous?.checkedAt) {
          playlist.recordPublication({
            state: previous.availability,
            checkedAt: previous.checkedAt,
            ...(previous.spotifyUrl ? { spotifyUrl: previous.spotifyUrl } : {}),
          });
        }
        return false;
      }
      evidence.set(playlist.id, snapshot(playlist));
      stored.set(playlist.id, playlist);
      return true;
    }),
    delete: jest.fn((id: string) => {
      stored.delete(id);
      evidence.delete(id);
    }),
  } as unknown as PlaylistRepositoryPort;
  const music = {
    readLibraryPlaylistPage: jest.fn(),
    readPlaylistPresence: jest.fn(),
    removeFromLibrary: jest.fn(),
    ...provider,
  };
  const useCase = new CheckPublicationAvailabilityUseCase(repository, {
    forUser: () => music,
  } as unknown as MusicProviderFactoryPort);
  return { useCase, repository, music, stored, evidence };
}

function forbidden(): SpotifyProviderError {
  return new SpotifyProviderError('SPOTIFY_PERMISSION_DENIED', {
    operation: 'readPlaylistPresence',
    category: 'forbidden',
    status: 403,
  });
}

function timeout(): SpotifyProviderError {
  return new SpotifyProviderError('SPOTIFY_UNAVAILABLE', {
    operation: 'readLibraryPlaylistPage',
    category: 'timeout',
    status: null,
  });
}

describe('CheckPublicationAvailabilityUseCase', () => {
  it('marks a publication available when a complete listing contains it and refreshes the url', async () => {
    const playlist = saved({
      id: 'local-1',
      spotifyId: 'sp1',
      availability: 'unknown',
    });
    const { useCase, music, stored } = harness([playlist], {
      readLibraryPlaylistPage: jest.fn().mockResolvedValue(
        page([{ id: 'sp1', url: 'https://open.spotify.com/playlist/sp1' }], {
          total: 1,
        }),
      ),
    });

    const result = await useCase.execute('user-1');

    expect(result).toEqual({
      completed: true,
      checkedCount: 1,
      availableCount: 1,
      absentCount: 0,
      notFoundCount: 0,
      unchangedCount: 0,
      error: null,
    });
    expect(stored.get('local-1')?.availability).toBe('available');
    expect(stored.get('local-1')?.spotifyUrl).toBe(
      'https://open.spotify.com/playlist/sp1',
    );
    expect(stored.get('local-1')?.availabilityCheckedAt).not.toEqual(PREVIOUS);
    expect(stored.get('local-1')?.name.getValue()).toBe('Evening mix');
    expect(stored.get('local-1')?.description).toBe('original description');
    expect(stored.get('local-1')?.trackCount).toBe(10);
    expect(music.readPlaylistPresence).not.toHaveBeenCalled();
  });

  it('treats a playlist seen on an incomplete listing as available and leaves the rest unchanged', async () => {
    const seen = saved({
      id: 'seen',
      spotifyId: 'sp-seen',
      availability: 'unknown',
    });
    const unseen = saved({
      id: 'unseen',
      spotifyId: 'sp-unseen',
      availability: 'available',
    });
    const { useCase, music } = harness([seen, unseen], {
      readLibraryPlaylistPage: jest
        .fn()
        .mockResolvedValueOnce(
          page(
            [
              {
                id: 'sp-seen',
                url: 'https://open.spotify.com/playlist/sp-seen',
              },
            ],
            {
              next: 'next',
              total: 100,
            },
          ),
        )
        .mockRejectedValueOnce(
          new BusinessRuleError('rate', 'SPOTIFY_RATE_LIMITED', {
            retryAfterSeconds: 30,
          }),
        ),
    });

    const result = await useCase.execute('user-1');

    expect(result).toEqual({
      completed: false,
      checkedCount: 1,
      availableCount: 1,
      absentCount: 0,
      notFoundCount: 0,
      unchangedCount: 1,
      error: { category: 'rate_limit', retryAfterSeconds: 30 },
    });
    expect(seen.availability).toBe('available');
    expect(unseen.availability).toBe('available');
    expect(unseen.availabilityCheckedAt).toEqual(PREVIOUS);
    expect(music.readPlaylistPresence).not.toHaveBeenCalled();
    expect(music.readLibraryPlaylistPage).toHaveBeenCalledTimes(2);
  });

  it('marks a missing id absent when the individual playlist still exists', async () => {
    const playlist = saved({
      id: 'local-1',
      spotifyId: 'sp1',
      availability: 'available',
    });
    const { useCase, music } = harness([playlist], {
      readLibraryPlaylistPage: jest.fn().mockResolvedValue(page([])),
      readPlaylistPresence: jest.fn().mockResolvedValue('present'),
    });

    const result = await useCase.execute('user-1');

    expect(result.absentCount).toBe(1);
    expect(result.completed).toBe(true);
    expect(result.error).toBeNull();
    expect(playlist.availability).toBe('absent');
    expect(playlist.spotifyUrl).toBe('https://open.spotify.com/playlist/old');
    expect(playlist.name.getValue()).toBe('Evening mix');
    expect(music.readPlaylistPresence).toHaveBeenCalledWith('sp1');
  });

  it('marks a missing id not_found when the individual playlist returns 404', async () => {
    const playlist = saved({
      id: 'local-1',
      spotifyId: 'sp1',
      availability: 'available',
    });
    const { useCase } = harness([playlist], {
      readLibraryPlaylistPage: jest.fn().mockResolvedValue(page([])),
      readPlaylistPresence: jest.fn().mockResolvedValue('missing'),
    });

    const result = await useCase.execute('user-1');

    expect(result).toMatchObject({
      completed: true,
      notFoundCount: 1,
      absentCount: 0,
      unchangedCount: 0,
      error: null,
    });
    expect(playlist.availability).toBe('not_found');
    expect(playlist.hasCover).toBe(true);
    expect(playlist.generation).toEqual(generation());
  });

  it('keeps the previous state when an individual check is forbidden', async () => {
    const playlist = saved({
      id: 'local-1',
      spotifyId: 'sp1',
      availability: 'available',
    });
    const { useCase } = harness([playlist], {
      readLibraryPlaylistPage: jest.fn().mockResolvedValue(page([])),
      readPlaylistPresence: jest.fn().mockRejectedValue(forbidden()),
    });

    const result = await useCase.execute('user-1');

    expect(result).toMatchObject({
      completed: true,
      checkedCount: 0,
      unchangedCount: 1,
      error: { category: 'forbidden' },
    });
    expect(playlist.availability).toBe('available');
    expect(playlist.availabilityCheckedAt).toEqual(PREVIOUS);
  });

  it('does not mark unseen playlists absent when the listing stops before the end', async () => {
    const playlist = saved({
      id: 'local-1',
      spotifyId: 'sp1',
      availability: 'not_found',
    });
    const { useCase, music } = harness([playlist], {
      readLibraryPlaylistPage: jest
        .fn()
        .mockRejectedValue(
          new InvalidProviderResponseError('readLibraryPlaylistPage'),
        ),
    });

    const result = await useCase.execute('user-1');

    expect(result.completed).toBe(false);
    expect(result.error).toEqual({ category: 'invalid_response' });
    expect(result.unchangedCount).toBe(1);
    expect(playlist.availability).toBe('not_found');
    expect(playlist.availabilityCheckedAt).toEqual(PREVIOUS);
    expect(music.readPlaylistPresence).not.toHaveBeenCalled();
  });

  it('preserves confirmed states when Spotify authentication fails', async () => {
    const playlist = saved({
      id: 'local-1',
      spotifyId: 'sp1',
      availability: 'available',
    });
    const { useCase } = harness([playlist], {
      readLibraryPlaylistPage: jest
        .fn()
        .mockRejectedValue(new SpotifyReauthRequiredError()),
    });

    const result = await useCase.execute('user-1');

    expect(result).toMatchObject({
      completed: false,
      unchangedCount: 1,
      error: { category: 'authentication' },
    });
    expect(playlist.availabilityCheckedAt).toEqual(PREVIOUS);
  });

  it('stops after a timeout and does not invent absence', async () => {
    const playlist = saved({ id: 'local-1', spotifyId: 'sp1' });
    const { useCase, music } = harness([playlist], {
      readLibraryPlaylistPage: jest.fn().mockRejectedValue(timeout()),
    });

    const result = await useCase.execute('user-1');

    expect(result.error).toEqual({ category: 'timeout' });
    expect(result.absentCount).toBe(0);
    expect(result.notFoundCount).toBe(0);
    expect(playlist.availability).toBe('unknown');
    expect(music.readPlaylistPresence).not.toHaveBeenCalled();
  });

  it('reports a network failure without changing a previously confirmed publication', async () => {
    const playlist = saved({
      id: 'local-1',
      spotifyId: 'sp1',
      availability: 'absent',
    });
    const { useCase } = harness([playlist], {
      readLibraryPlaylistPage: jest.fn().mockRejectedValue(
        new SpotifyProviderError('SPOTIFY_UNAVAILABLE', {
          operation: 'readLibraryPlaylistPage',
          category: 'network',
          status: null,
        }),
      ),
    });

    const result = await useCase.execute('user-1');

    expect(result.error).toEqual({ category: 'network' });
    expect(playlist.availability).toBe('absent');
    expect(playlist.availabilityCheckedAt).toEqual(PREVIOUS);
  });

  it('keeps completed true and reports an error when the listing finishes but a later probe fails', async () => {
    const found = saved({ id: 'found', spotifyId: 'sp-found' });
    const blocked = saved({
      id: 'blocked',
      spotifyId: 'sp-blocked',
      availability: 'available',
    });
    const { useCase, music } = harness([found, blocked], {
      readLibraryPlaylistPage: jest
        .fn()
        .mockResolvedValue(page([{ id: 'sp-found' }])),
      readPlaylistPresence: jest.fn().mockRejectedValue(forbidden()),
    });

    const result = await useCase.execute('user-1');

    expect(result).toMatchObject({
      completed: true,
      availableCount: 1,
      unchangedCount: 1,
      error: { category: 'forbidden' },
    });
    expect(music.readPlaylistPresence).toHaveBeenCalledTimes(1);
    expect(music.readPlaylistPresence).toHaveBeenCalledWith('sp-blocked');
    expect(blocked.availabilityCheckedAt).toEqual(PREVIOUS);
  });

  it('stops remaining individual checks after a quota error', async () => {
    const first = saved({
      id: 'a',
      spotifyId: 'sp-a',
      availability: 'available',
    });
    const second = saved({
      id: 'b',
      spotifyId: 'sp-b',
      availability: 'unknown',
    });
    const presence = jest.fn().mockRejectedValueOnce(
      new BusinessRuleError('rate', 'SPOTIFY_RATE_LIMITED', {
        retryAfterSeconds: 12,
      }),
    );
    const { useCase } = harness([first, second], {
      readLibraryPlaylistPage: jest.fn().mockResolvedValue(page([])),
      readPlaylistPresence: presence,
    });

    const result = await useCase.execute('user-1');

    expect(result).toMatchObject({
      completed: true,
      checkedCount: 0,
      unchangedCount: 2,
      error: { category: 'rate_limit', retryAfterSeconds: 12 },
    });
    expect(presence).toHaveBeenCalledTimes(1);
    expect(first.availability).toBe('available');
    expect(second.availability).toBe('unknown');
  });

  it('stops at the page cap without treating the unseen remainder as absent', async () => {
    const seen = saved({ id: 'seen', spotifyId: 'sp-seen' });
    const hidden = saved({
      id: 'hidden',
      spotifyId: 'sp-hidden',
      availability: 'available',
    });
    const readLibraryPlaylistPage = jest.fn().mockResolvedValue(
      page([{ id: 'sp-seen' }], {
        next: 'next',
        total: 1_000_000,
        limit: 50,
      }),
    );
    const { useCase, music } = harness([seen, hidden], {
      readLibraryPlaylistPage,
    });

    const result = await useCase.execute('user-1');

    expect(readLibraryPlaylistPage).toHaveBeenCalledTimes(200);
    expect(result).toMatchObject({
      completed: false,
      availableCount: 1,
      unchangedCount: 1,
      error: { category: 'incomplete' },
    });
    expect(hidden.availability).toBe('available');
    expect(hidden.availabilityCheckedAt).toEqual(PREVIOUS);
    expect(music.readPlaylistPresence).not.toHaveBeenCalled();
  });

  it('does not treat a page that omits next as a finished listing', async () => {
    const seen = saved({ id: 'seen', spotifyId: 'sp-seen' });
    const hidden = saved({
      id: 'hidden',
      spotifyId: 'sp-hidden',
      availability: 'available',
    });
    const { useCase, music } = harness([seen, hidden], {
      readLibraryPlaylistPage: jest.fn().mockResolvedValue({
        items: [{ id: 'sp-seen', url: null }],
        next: undefined,
        total: 80,
        limit: 50,
      }),
    });

    const result = await useCase.execute('user-1');

    expect(result.completed).toBe(false);
    expect(result.error).toEqual({ category: 'invalid_response' });
    expect(seen.availability).toBe('available');
    expect(hidden.availability).toBe('available');
    expect(hidden.availabilityCheckedAt).toEqual(PREVIOUS);
    expect(music.readPlaylistPresence).not.toHaveBeenCalled();
  });

  it('does not call Spotify when there is nothing to check', async () => {
    const { useCase, music } = harness([], {});

    await expect(useCase.execute('user-1')).resolves.toEqual({
      completed: true,
      checkedCount: 0,
      availableCount: 0,
      absentCount: 0,
      notFoundCount: 0,
      unchangedCount: 0,
      error: null,
    });
    expect(music.readLibraryPlaylistPage).not.toHaveBeenCalled();
  });

  it('does not restore available when a removal commits newer evidence during the check', async () => {
    const playlist = saved({
      id: 'local-1',
      spotifyId: 'sp1',
      availability: 'available',
    });
    const { useCase, music, stored, evidence } = harness([playlist], {});
    const removedAt = new Date(Date.now() + 60_000);
    jest.mocked(music.readLibraryPlaylistPage).mockImplementation(() => {
      playlist.recordPublication({ state: 'absent', checkedAt: removedAt });
      evidence.set(playlist.id, snapshot(playlist));
      return Promise.resolve(
        page([
          { id: 'sp1', url: 'https://open.spotify.com/playlist/still-listed' },
        ]),
      );
    });

    const result = await useCase.execute('user-1');

    expect(result).toMatchObject({
      completed: true,
      availableCount: 0,
      unchangedCount: 1,
    });
    expect(stored.get('local-1')?.availability).toBe('absent');
    expect(stored.get('local-1')?.availabilityCheckedAt).toEqual(removedAt);
    expect(stored.get('local-1')?.name.getValue()).toBe('Evening mix');
    expect(music.readPlaylistPresence).not.toHaveBeenCalled();
  });

  it('does not recreate a creation deleted while availability was being checked', async () => {
    const playlist = saved({
      id: 'local-1',
      spotifyId: 'sp1',
      availability: 'available',
    });
    const { useCase, music, stored, evidence } = harness([playlist], {});
    jest.mocked(music.readLibraryPlaylistPage).mockImplementation(() => {
      stored.delete(playlist.id);
      evidence.delete(playlist.id);
      return Promise.resolve(
        page([
          { id: 'sp1', url: 'https://open.spotify.com/playlist/still-listed' },
        ]),
      );
    });

    const result = await useCase.execute('user-1');

    expect(result.availableCount).toBe(0);
    expect(stored.has('local-1')).toBe(false);
  });

  it('keeps a newer removal when the follow-up probe would record an older absence', async () => {
    const playlist = saved({
      id: 'local-1',
      spotifyId: 'sp1',
      availability: 'available',
    });
    const { useCase, music, stored, evidence } = harness([playlist], {});
    const removedAt = new Date(Date.now() + 60_000);
    jest.mocked(music.readLibraryPlaylistPage).mockResolvedValue(page([]));
    jest.mocked(music.readPlaylistPresence).mockImplementation(() => {
      playlist.recordPublication({ state: 'absent', checkedAt: removedAt });
      evidence.set(playlist.id, snapshot(playlist));
      return Promise.resolve('missing');
    });

    const result = await useCase.execute('user-1');

    expect(result).toMatchObject({
      completed: true,
      absentCount: 0,
      notFoundCount: 0,
      unchangedCount: 1,
    });
    expect(stored.get('local-1')?.availability).toBe('absent');
    expect(stored.get('local-1')?.availabilityCheckedAt).toEqual(removedAt);
  });
});
