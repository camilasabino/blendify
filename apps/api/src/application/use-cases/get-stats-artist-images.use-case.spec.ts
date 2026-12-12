import { Logger } from '@nestjs/common';
import { BusinessRuleError } from '@/domain/errors/business-rule.error';
import { CatalogUnavailableError } from '@/domain/errors/catalog-unavailable.error';
import type { CatalogProviderFactoryPort } from '@/domain/repositories/catalog-provider.port';
import type { UsageStatsRepositoryPort } from '@/domain/repositories/usage-stats.repository.port';
import { GetStatsArtistImagesUseCase } from './get-stats-artist-images.use-case';

const artist = (id: string) => ({
  imageUrl: `https://i.scdn.co/image/${id}`,
  externalUrl: `https://open.spotify.com/artist/${id}`,
});

function useCaseFor(ids: string[], getArtistsByIds: jest.Mock) {
  const getStats = jest.fn().mockResolvedValue({
    topArtists: ids.map((seedKey) => ({ seedKey })),
  });
  return new GetStatsArtistImagesUseCase(
    { getStats } as unknown as UsageStatsRepositoryPort,
    {
      forMarket: () => ({ getArtistsByIds }),
    } as unknown as CatalogProviderFactoryPort,
  );
}

describe('GetStatsArtistImagesUseCase', () => {
  beforeAll(() => {
    Logger.overrideLogger(false);
  });

  it('resolves the images of the ranked artists', async () => {
    const lookup = jest.fn(([id]: string[]) => Promise.resolve([artist(id)]));

    await expect(
      useCaseFor(['a', 'b'], lookup).execute('user-1'),
    ).resolves.toEqual({
      images: {
        a: 'https://i.scdn.co/image/a',
        b: 'https://i.scdn.co/image/b',
      },
      urls: {
        a: 'https://open.spotify.com/artist/a',
        b: 'https://open.spotify.com/artist/b',
      },
    });
  });

  it('keeps the profile link of an artist without an image', async () => {
    const lookup = jest.fn(([id]: string[]) =>
      Promise.resolve([
        { externalUrl: `https://open.spotify.com/artist/${id}` },
      ]),
    );

    await expect(useCaseFor(['a'], lookup).execute('user-1')).resolves.toEqual({
      images: {},
      urls: { a: 'https://open.spotify.com/artist/a' },
    });
  });

  it('skips an artist that cannot be resolved', async () => {
    const lookup = jest.fn(([id]: string[]) =>
      id === 'gone'
        ? Promise.reject(new Error('not found'))
        : Promise.resolve([artist(id)]),
    );

    await expect(
      useCaseFor(['gone', 'b'], lookup).execute('user-1'),
    ).resolves.toEqual({
      images: { b: 'https://i.scdn.co/image/b' },
      urls: { b: 'https://open.spotify.com/artist/b' },
    });
  });

  it.each([
    ['rate limit', new BusinessRuleError('slow down', 'SPOTIFY_RATE_LIMITED')],
    ['outage', new CatalogUnavailableError()],
  ])('stops asking Spotify after a %s', async (_case, failure) => {
    const lookup = jest
      .fn()
      .mockResolvedValueOnce([artist('a')])
      .mockRejectedValue(failure);

    await expect(
      useCaseFor(['a', 'b', 'c'], lookup).execute('user-1'),
    ).resolves.toEqual({
      images: { a: 'https://i.scdn.co/image/a' },
      urls: { a: 'https://open.spotify.com/artist/a' },
    });
    expect(lookup).toHaveBeenCalledTimes(2);
  });
});
