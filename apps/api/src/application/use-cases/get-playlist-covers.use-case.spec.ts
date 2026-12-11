import type { MusicProviderFactoryPort } from '@/domain/repositories/music-provider.factory.port';
import type { PlaylistRepositoryPort } from '@/domain/repositories/playlist.repository.port';
import { GetPlaylistCoversUseCase } from './get-playlist-covers.use-case';

function useCaseFor(
  owned: Array<{ id: string; spotifyId?: string }>,
  images: Array<[string, string]> = [],
) {
  const listLibrary = jest.fn().mockResolvedValue(owned);
  const getPlaylistCovers = jest.fn().mockResolvedValue(new Map(images));
  const useCase = new GetPlaylistCoversUseCase(
    { listLibrary } as unknown as PlaylistRepositoryPort,
    {
      forUser: () => ({ getPlaylistCovers }),
    } as unknown as MusicProviderFactoryPort,
  );
  return { useCase, listLibrary, getPlaylistCovers };
}

describe('GetPlaylistCoversUseCase', () => {
  it('returns covers keyed by Library id for the owned playlists only', async () => {
    const { useCase, listLibrary, getPlaylistCovers } = useCaseFor(
      [
        { id: 'one', spotifyId: 'sp1' },
        { id: 'two', spotifyId: 'sp2' },
      ],
      [['sp1', 'https://image-cdn.example/1']],
    );

    await expect(
      useCase.execute('user-1', ['one', 'two', 'not-mine']),
    ).resolves.toEqual({ covers: { one: 'https://image-cdn.example/1' } });
    expect(listLibrary).toHaveBeenCalledWith('user-1', {});
    expect(getPlaylistCovers).toHaveBeenCalledWith(
      ['sp1', 'sp2'],
      ['sp1', 'sp2'],
    );
  });

  it('looks up only the requested page but offers the whole Library for caching', async () => {
    const { useCase, getPlaylistCovers } = useCaseFor([
      { id: 'one', spotifyId: 'sp1' },
      { id: 'two', spotifyId: 'sp2' },
    ]);

    await useCase.execute('user-1', ['two']);

    expect(getPlaylistCovers).toHaveBeenCalledWith(['sp2'], ['sp1', 'sp2']);
  });

  it('does not call Spotify when none of the playlists is linked', async () => {
    const { useCase, getPlaylistCovers } = useCaseFor([]);

    await expect(useCase.execute('user-1', ['not-mine'])).resolves.toEqual({
      covers: {},
    });
    expect(getPlaylistCovers).not.toHaveBeenCalled();
  });
});
