import { PopularityMode, TrackOrderMode } from '@melofuse/contracts';
import { BusinessRuleError } from '@/domain/errors/business-rule.error';
import { Playlist } from '@/domain/playlist/playlist.entity';
import type { MusicProviderFactoryPort } from '@/domain/repositories/music-provider.factory.port';
import type { PlaylistRepositoryPort } from '@/domain/repositories/playlist.repository.port';
import { PlaylistName } from '@/domain/value-objects/playlist-name.vo';
import { BulkLibraryUseCase } from './bulk-library.use-case';
import { RemovePlaylistFromLibraryUseCase } from './remove-playlist-from-library.use-case';
import { RemovePublicationUseCase } from './remove-publication.use-case';

const PREVIOUS = new Date('2026-01-01T00:00:00.000Z');

function saved(id = 'local-1', spotifyId = 'sp1'): Playlist {
  return Playlist.rehydrate({
    id,
    userId: 'user-1',
    name: PlaylistName.create('Evening mix'),
    description: 'original description',
    spotifyId,
    spotifyUrl: 'https://open.spotify.com/playlist/old',
    seeds: [{ type: 'artist', id: 'artist-1', name: 'Sade' }],
    generation: {
      kind: 'artist_mix',
      filters: {
        region: null,
        femaleVocals: false,
        releaseRange: null,
        excludeLive: false,
      },
      version: 2,
      exclusions: { artists: [], tracks: [] },
      targetDurationMinutes: null,
      popularity: PopularityMode.BALANCED,
      orderMode: TrackOrderMode.ARTIST,
      tracksPerSeed: 10,
      seeds: [{ id: 'artist-1', name: 'Sade' }],
    },
    availability: 'available',
    availabilityCheckedAt: PREVIOUS,
    hasCover: true,
    trackCount: 10,
    totalDurationMs: 1_000,
    createdAt: PREVIOUS,
    updatedAt: PREVIOUS,
  });
}

type PublicationSnapshot = {
  availability: Playlist['availability'];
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

function repository(playlists: Playlist[]) {
  const stored = new Map(playlists.map((playlist) => [playlist.id, playlist]));
  const evidence = new Map(
    playlists.map((playlist) => [playlist.id, snapshot(playlist)]),
  );
  const applyPublicationEvidence = jest.fn((playlist: Playlist) => {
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
  });
  const deleteRow = jest.fn((id: string) => {
    stored.delete(id);
    evidence.delete(id);
  });
  const port = {
    findById: jest.fn((id: string) => stored.get(id) ?? null),
    listLibrary: jest.fn(
      (_userId: string, filter: { playlistIds?: string[] }) =>
        [...stored.values()].filter((playlist) =>
          filter.playlistIds ? filter.playlistIds.includes(playlist.id) : true,
        ),
    ),
    applyPublicationEvidence,
    delete: deleteRow,
  } as unknown as PlaylistRepositoryPort;
  return { port, stored, evidence, applyPublicationEvidence, deleteRow };
}

describe('RemovePublicationUseCase', () => {
  it('unfollows the playlist and keeps the creation, recipe and cover', async () => {
    const playlist = saved();
    const { port, stored, deleteRow } = repository([playlist]);
    const removeFromLibrary = jest.fn().mockResolvedValue('removed');
    const useCase = new RemovePublicationUseCase(port, {
      forUser: () => ({ removeFromLibrary }),
    } as unknown as MusicProviderFactoryPort);

    const publication = await useCase.execute('user-1', 'local-1');

    expect(removeFromLibrary).toHaveBeenCalledWith('sp1');
    expect(publication.state).toBe('absent');
    const kept = stored.get('local-1');
    expect(kept?.name.getValue()).toBe('Evening mix');
    expect(kept?.description).toBe('original description');
    expect(kept?.trackCount).toBe(10);
    expect(kept?.hasCover).toBe(true);
    expect(kept?.generation.kind).toBe('artist_mix');
    expect(kept?.availabilityCheckedAt).not.toEqual(PREVIOUS);
    expect(deleteRow).not.toHaveBeenCalled();
  });

  it('records not_found when Spotify answers 404 and leaves the creation in place', async () => {
    const playlist = saved();
    const { port, deleteRow } = repository([playlist]);
    const useCase = new RemovePublicationUseCase(port, {
      forUser: () => ({
        removeFromLibrary: jest.fn().mockResolvedValue('missing'),
      }),
    } as unknown as MusicProviderFactoryPort);

    await expect(useCase.execute('user-1', 'local-1')).resolves.toMatchObject({
      state: 'not_found',
    });
    expect(playlist.description).toBe('original description');
    expect(deleteRow).not.toHaveBeenCalled();
  });

  it('does not change the creation when Spotify refuses the removal', async () => {
    const playlist = saved();
    const { port, applyPublicationEvidence } = repository([playlist]);
    const useCase = new RemovePublicationUseCase(port, {
      forUser: () => ({
        removeFromLibrary: jest.fn().mockRejectedValue(
          new BusinessRuleError('rate', 'SPOTIFY_RATE_LIMITED', {
            retryAfterSeconds: 8,
          }),
        ),
      }),
    } as unknown as MusicProviderFactoryPort);

    await expect(useCase.execute('user-1', 'local-1')).rejects.toMatchObject({
      code: 'SPOTIFY_RATE_LIMITED',
    });
    expect(playlist.availability).toBe('available');
    expect(playlist.availabilityCheckedAt).toEqual(PREVIOUS);
    expect(applyPublicationEvidence).not.toHaveBeenCalled();
  });

  it('does not call Spotify again when the publication is already absent', async () => {
    const playlist = saved();
    playlist.recordPublication({ state: 'absent', checkedAt: PREVIOUS });
    const checkedAt = playlist.availabilityCheckedAt;
    const { port } = repository([playlist]);
    const removeFromLibrary = jest.fn();
    const useCase = new RemovePublicationUseCase(port, {
      forUser: () => ({ removeFromLibrary }),
    } as unknown as MusicProviderFactoryPort);

    await expect(useCase.execute('user-1', 'local-1')).resolves.toMatchObject({
      state: 'absent',
    });
    expect(removeFromLibrary).not.toHaveBeenCalled();
    expect(playlist.availabilityCheckedAt).toEqual(checkedAt);
  });

  it('rejects a playlist the user does not own without calling Spotify', async () => {
    const { port } = repository([saved()]);
    const removeFromLibrary = jest.fn();
    const useCase = new RemovePublicationUseCase(port, {
      forUser: () => ({ removeFromLibrary }),
    } as unknown as MusicProviderFactoryPort);

    await expect(
      useCase.execute('other-user', 'local-1'),
    ).rejects.toMatchObject({
      code: 'PLAYLIST_NOT_FOUND',
    });
    expect(removeFromLibrary).not.toHaveBeenCalled();
  });

  it('does not recreate a creation deleted while Spotify removal is in flight', async () => {
    const playlist = saved();
    const { port, stored, evidence } = repository([playlist]);
    const useCase = new RemovePublicationUseCase(port, {
      forUser: () => ({
        removeFromLibrary: jest.fn(() => {
          stored.delete(playlist.id);
          evidence.delete(playlist.id);
          return Promise.resolve('removed');
        }),
      }),
    } as unknown as MusicProviderFactoryPort);

    await expect(useCase.execute('user-1', 'local-1')).rejects.toMatchObject({
      code: 'PLAYLIST_NOT_FOUND',
    });
    expect(stored.has('local-1')).toBe(false);
  });

  it('keeps newer availability evidence when an older removal confirmation arrives later', async () => {
    const playlist = saved();
    const { port, stored, evidence } = repository([playlist]);
    const newer = new Date('2026-12-14T12:00:00.000Z');
    const useCase = new RemovePublicationUseCase(port, {
      forUser: () => ({
        removeFromLibrary: jest.fn(() => {
          playlist.recordPublication({ state: 'available', checkedAt: newer });
          evidence.set(playlist.id, snapshot(playlist));
          return Promise.resolve('removed');
        }),
      }),
    } as unknown as MusicProviderFactoryPort);

    jest.useFakeTimers({ now: new Date('2026-12-14T11:00:00.000Z') });
    try {
      const publication = await useCase.execute('user-1', 'local-1');
      expect(publication.state).toBe('available');
      expect(stored.get('local-1')?.availability).toBe('available');
      expect(stored.get('local-1')?.availabilityCheckedAt).toEqual(newer);
      expect(stored.get('local-1')?.name.getValue()).toBe('Evening mix');
    } finally {
      jest.useRealTimers();
    }
  });
});

describe('local and bulk removal', () => {
  it('deletes the local creation without calling Spotify', async () => {
    const playlist = saved();
    const { port, stored } = repository([playlist]);
    const forUser = jest.fn();
    const useCase = new RemovePlaylistFromLibraryUseCase(port);

    await useCase.execute('user-1', 'local-1');

    expect(stored.has('local-1')).toBe(false);
    expect(forUser).not.toHaveBeenCalled();
  });

  it('removes only the selected publications and stops the rest on quota', async () => {
    const first = saved('a', 'sp-a');
    const second = saved('b', 'sp-b');
    const third = saved('c', 'sp-c');
    const { port, deleteRow } = repository([first, second, third]);
    const removeFromLibrary = jest
      .fn()
      .mockResolvedValueOnce('removed')
      .mockRejectedValueOnce(
        new BusinessRuleError('rate', 'SPOTIFY_RATE_LIMITED', {
          retryAfterSeconds: 5,
        }),
      );
    const publication = new RemovePublicationUseCase(port, {
      forUser: () => ({ removeFromLibrary }),
    } as unknown as MusicProviderFactoryPort);
    const bulk = new BulkLibraryUseCase(
      port,
      new RemovePlaylistFromLibraryUseCase(port),
      publication,
    );

    const result = await bulk.execute('user-1', 'remove_from_spotify', [
      'a',
      'b',
      'c',
      'foreign',
    ]);

    expect(result).toEqual({
      action: 'remove_from_spotify',
      affected: 1,
      failed: 3,
    });
    expect(first.availability).toBe('absent');
    expect(second.availability).toBe('available');
    expect(third.availability).toBe('available');
    expect(removeFromLibrary).toHaveBeenCalledTimes(2);
    expect(deleteRow).not.toHaveBeenCalled();
  });

  it('deletes only authorized local rows and never calls Spotify', async () => {
    const owned = saved('a', 'sp-a');
    const { port, stored } = repository([owned]);
    const forUser = jest.fn();
    const bulk = new BulkLibraryUseCase(
      port,
      new RemovePlaylistFromLibraryUseCase(port),
      new RemovePublicationUseCase(port, {
        forUser,
      }),
    );

    const result = await bulk.execute('user-1', 'remove_from_melofuse', [
      'a',
      'foreign',
    ]);

    expect(result).toEqual({
      action: 'remove_from_melofuse',
      affected: 1,
      failed: 1,
    });
    expect(stored.has('a')).toBe(false);
    expect(forUser).not.toHaveBeenCalled();
  });
});
