import { PopularityMode, TrackOrderMode } from '@melofuse/contracts';
import { GetUserStatsUseCase } from './get-user-stats.use-case';
import { ResetUserStatsUseCase } from './reset-user-stats.use-case';
import { SearchTracksUseCase } from './search-tracks.use-case';
import { RemovePlaylistFromLibraryUseCase } from './remove-playlist-from-library.use-case';
import { Playlist } from '@/domain/playlist/playlist.entity';
import { Track } from '@/domain/track/track.entity';
import { ArtistId } from '@/domain/value-objects/artist-id.vo';
import { TrackId } from '@/domain/value-objects/track-id.vo';
import type { PlaylistRepositoryPort } from '@/domain/repositories/playlist.repository.port';
import type { CatalogProviderFactoryPort } from '@/domain/repositories/catalog-provider.port';
import type { UserRepositoryPort } from '@/domain/repositories/user.repository.port';
import type { UsageStatsRepositoryPort } from '@/domain/repositories/usage-stats.repository.port';
import { User } from '@/domain/user/user.entity';

function makeUser(): User {
  return User.create({ id: 'user-1', spotifyId: 's1', displayName: 'Camila' });
}

function makePlaylist(): Playlist {
  const seed = { id: 'artist-1', name: 'Sade' };
  return Playlist.create({
    id: 'playlist-1',
    userId: 'user-1',
    name: 'Evening mix',
    seeds: [{ type: 'artist', ...seed }],
    tracks: [],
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
      seeds: [seed],
    },
  });
}

describe('thin application use cases', () => {
  it('GetUserStatsUseCase loads stats for an existing user', async () => {
    const getStats = jest.fn().mockResolvedValue({ uniqueArtists: 2 });
    const users = {
      findById: jest.fn().mockResolvedValue(makeUser()),
    } as unknown as UserRepositoryPort;
    const usage = { getStats } as unknown as UsageStatsRepositoryPort;

    await expect(
      new GetUserStatsUseCase(usage, users).execute('user-1'),
    ).resolves.toEqual({ uniqueArtists: 2 });
    expect(getStats).toHaveBeenCalledWith('user-1', { topLimit: 10 });
  });

  it('GetUserStatsUseCase rejects unknown users', async () => {
    const users = {
      findById: jest.fn().mockResolvedValue(null),
    } as unknown as UserRepositoryPort;
    const usage = {
      getStats: jest.fn(),
    } as unknown as UsageStatsRepositoryPort;

    await expect(
      new GetUserStatsUseCase(usage, users).execute('missing'),
    ).rejects.toMatchObject({ code: 'USER_NOT_FOUND' });
  });

  it('ResetUserStatsUseCase resets for an existing user', async () => {
    const resetStats = jest.fn().mockResolvedValue(undefined);
    const users = {
      findById: jest.fn().mockResolvedValue(makeUser()),
    } as unknown as UserRepositoryPort;
    const usage = { resetStats } as unknown as UsageStatsRepositoryPort;

    await new ResetUserStatsUseCase(usage, users).execute('user-1');
    expect(resetStats).toHaveBeenCalledWith('user-1');
  });

  it('ResetUserStatsUseCase rejects unknown users', async () => {
    const users = {
      findById: jest.fn().mockResolvedValue(null),
    } as unknown as UserRepositoryPort;
    const usage = {
      resetStats: jest.fn(),
    } as unknown as UsageStatsRepositoryPort;

    await expect(
      new ResetUserStatsUseCase(usage, users).execute('missing'),
    ).rejects.toMatchObject({ code: 'USER_NOT_FOUND' });
  });

  it('SearchTracksUseCase returns mapped tracks and ignores short queries', async () => {
    const track = Track.create({
      id: TrackId.create('t1'),
      name: 'Smooth Operator',
      artistId: ArtistId.create('a1'),
      artistName: 'Sade',
      durationMs: 1000,
      popularity: 80,
      uri: 'spotify:track:t1',
    });
    const searchTracks = jest.fn().mockResolvedValue([track]);
    const forMarket = jest.fn(() => ({ searchTracks }));
    const useCase = new SearchTracksUseCase({
      forMarket,
    } as unknown as CatalogProviderFactoryPort);

    await expect(useCase.execute('a')).resolves.toEqual([]);
    await expect(useCase.execute('Sade', 10, 'AR')).resolves.toMatchObject([
      { id: 't1', name: 'Smooth Operator' },
    ]);
    expect(forMarket).toHaveBeenCalledWith('AR');
  });

  it('RemovePlaylistFromLibraryUseCase deletes the local creation', async () => {
    const playlist = makePlaylist();
    const del = jest.fn().mockResolvedValue(undefined);
    const playlists = {
      findById: jest.fn().mockResolvedValue(playlist),
      delete: del,
    } as unknown as PlaylistRepositoryPort;

    await new RemovePlaylistFromLibraryUseCase(playlists).execute(
      'user-1',
      'playlist-1',
    );
    expect(del).toHaveBeenCalledWith('playlist-1');
  });

  it('RemovePlaylistFromLibraryUseCase keeps another user creation', async () => {
    const del = jest.fn();
    const playlists = {
      findById: jest.fn().mockResolvedValue(makePlaylist()),
      delete: del,
    } as unknown as PlaylistRepositoryPort;

    await expect(
      new RemovePlaylistFromLibraryUseCase(playlists).execute(
        'user-2',
        'playlist-1',
      ),
    ).rejects.toMatchObject({ code: 'PLAYLIST_NOT_FOUND' });
    expect(del).not.toHaveBeenCalled();
  });

  it('RemovePlaylistFromLibraryUseCase rejects foreign playlists', async () => {
    const playlists = {
      findById: jest.fn().mockResolvedValue(null),
    } as unknown as PlaylistRepositoryPort;

    await expect(
      new RemovePlaylistFromLibraryUseCase(playlists).execute(
        'user-1',
        'missing',
      ),
    ).rejects.toMatchObject({ code: 'PLAYLIST_NOT_FOUND' });
  });
});
