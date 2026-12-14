import { Logger } from '@nestjs/common';
import { BusinessRuleError } from '@/domain/errors/business-rule.error';
import { CatalogUnavailableError } from '@/domain/errors/catalog-unavailable.error';
import type { CatalogProviderPort } from '@/domain/repositories/catalog-provider.port';
import { LookupRecipeArtworkUseCase } from './lookup-recipe-artwork.use-case';

function catalogFor(
  getArtistsByIds: jest.Mock = jest.fn((ids: string[]) =>
    Promise.resolve([{ imageUrl: `https://i.scdn.co/image/${ids[0]}` }]),
  ),
  getTracksByIds: jest.Mock = jest.fn((ids: string[]) =>
    Promise.resolve([{ albumImageUrl: `https://i.scdn.co/image/${ids[0]}` }]),
  ),
) {
  const catalog = {
    getArtistsByIds,
    getTracksByIds,
    searchArtists: jest.fn(() => {
      throw new Error('searchArtists');
    }),
    searchTracks: jest.fn(() => {
      throw new Error('searchTracks');
    }),
    resolveTrack: jest.fn(() => {
      throw new Error('resolveTrack');
    }),
  } as unknown as CatalogProviderPort;
  const forMarket = jest.fn(() => catalog);
  const useCase = new LookupRecipeArtworkUseCase({ forMarket });
  return { useCase, forMarket, getArtistsByIds, getTracksByIds };
}

describe('LookupRecipeArtworkUseCase', () => {
  beforeAll(() => {
    Logger.overrideLogger(false);
  });

  it('does not open the catalog when nothing is selected', async () => {
    const { useCase, forMarket, getArtistsByIds, getTracksByIds } =
      catalogFor();

    await expect(
      useCase.execute({ artistIds: [], trackIds: [] }),
    ).resolves.toEqual({ artists: {}, tracks: {} });
    expect(forMarket).not.toHaveBeenCalled();
    expect(getArtistsByIds).not.toHaveBeenCalled();
    expect(getTracksByIds).not.toHaveBeenCalled();
  });

  it('loads each selected artist id once and does not search by name', async () => {
    const { useCase, getArtistsByIds, getTracksByIds } = catalogFor();

    await expect(
      useCase.execute({
        artistIds: ['sade', 'sade', 'prince'],
        trackIds: [],
      }),
    ).resolves.toEqual({
      artists: {
        sade: 'https://i.scdn.co/image/sade',
        prince: 'https://i.scdn.co/image/prince',
      },
      tracks: {},
    });
    expect(getArtistsByIds.mock.calls).toEqual([[['sade']], [['prince']]]);
    expect(getTracksByIds).not.toHaveBeenCalled();
  });

  it('loads a discover track by id', async () => {
    const { useCase, getArtistsByIds, getTracksByIds } = catalogFor();

    await expect(
      useCase.execute({ artistIds: [], trackIds: ['track-1'] }),
    ).resolves.toEqual({
      artists: {},
      tracks: { 'track-1': 'https://i.scdn.co/image/track-1' },
    });
    expect(getArtistsByIds).not.toHaveBeenCalled();
    expect(getTracksByIds.mock.calls).toEqual([[['track-1']]]);
  });

  it('omits artwork that is missing or not an https url and keeps going', async () => {
    const getArtistsByIds = jest.fn((ids: string[]) => {
      const id = ids[0];
      if (id === 'gone') {
        return Promise.reject(new Error('Spotify getArtist failed'));
      }
      if (id === 'plain') {
        return Promise.resolve([]);
      }
      if (id === 'http') {
        return Promise.resolve([{ imageUrl: 'http://images.example/http' }]);
      }
      return Promise.resolve([{ imageUrl: `https://i.scdn.co/image/${id}` }]);
    });
    const { useCase } = catalogFor(getArtistsByIds);

    await expect(
      useCase.execute({
        artistIds: ['gone', 'plain', 'http', 'sade'],
        trackIds: [],
      }),
    ).resolves.toEqual({
      artists: { sade: 'https://i.scdn.co/image/sade' },
      tracks: {},
    });
    expect(getArtistsByIds).toHaveBeenCalledTimes(4);
  });

  it.each([
    ['rate limit', new BusinessRuleError('slow down', 'SPOTIFY_RATE_LIMITED')],
    ['quota', new BusinessRuleError('quota', 'SPOTIFY_QUOTA_EXCEEDED')],
    ['outage', new CatalogUnavailableError()],
  ])(
    'stops after a %s without requesting the remaining seeds',
    async (_case, failure) => {
      const getArtistsByIds = jest
        .fn()
        .mockResolvedValueOnce([{ imageUrl: 'https://i.scdn.co/image/sade' }])
        .mockRejectedValue(failure);
      const { useCase, getTracksByIds } = catalogFor(getArtistsByIds);

      await expect(
        useCase.execute({
          artistIds: ['sade', 'prince', 'missing'],
          trackIds: ['track-1'],
        }),
      ).resolves.toEqual({
        artists: { sade: 'https://i.scdn.co/image/sade' },
        tracks: {},
      });
      expect(getArtistsByIds).toHaveBeenCalledTimes(2);
      expect(getTracksByIds).not.toHaveBeenCalled();
    },
  );
});
