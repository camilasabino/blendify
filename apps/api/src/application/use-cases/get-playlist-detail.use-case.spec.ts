import { PopularityMode, TrackOrderMode } from '@melofuse/contracts';
import { Playlist } from '@/domain/playlist/playlist.entity';
import type { PlaylistRepositoryPort } from '@/domain/repositories/playlist.repository.port';
import { GetPlaylistDetailUseCase } from './get-playlist-detail.use-case';

function makePlaylist(userId = 'user-1'): Playlist {
  const seed = { id: 'artist-1', name: 'Sade' };
  return Playlist.create({
    id: 'playlist-1',
    userId,
    name: 'Evening mix',
    description: 'original',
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

describe('GetPlaylistDetailUseCase', () => {
  it('returns the stored recipe without asking Spotify', async () => {
    const playlist = makePlaylist();
    playlist.linkToSpotify('sp1', 'https://open.spotify.com/playlist/sp1');
    const findById = jest.fn().mockResolvedValue(playlist);
    const useCase = new GetPlaylistDetailUseCase({
      findById,
    } as unknown as PlaylistRepositoryPort);

    const detail = await useCase.execute('user-1', 'playlist-1');

    expect(detail.generation.kind).toBe('artist_mix');
    expect(detail.description).toBe('original');
    expect(detail.publication).toMatchObject({ state: 'available' });
    expect(detail).not.toHaveProperty('tracks');
    expect(findById).toHaveBeenCalledTimes(1);
  });

  it('rejects a playlist the user does not own', async () => {
    const useCase = new GetPlaylistDetailUseCase({
      findById: jest.fn().mockResolvedValue(makePlaylist('other')),
    } as unknown as PlaylistRepositoryPort);

    await expect(useCase.execute('user-1', 'playlist-1')).rejects.toMatchObject(
      {
        code: 'PLAYLIST_NOT_FOUND',
      },
    );
  });
});
