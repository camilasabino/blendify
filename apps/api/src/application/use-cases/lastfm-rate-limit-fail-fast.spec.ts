import { Logger } from '@nestjs/common';
import {
  emptySelectionFilters,
  PopularityMode,
  type MusicRegion,
} from '@melofuse/contracts';
import { describeAiGenerationFailure } from '@/application/services/ai-generation-failure';
import { DiscoveryProviderError } from '@/domain/errors/discovery-provider.error';
import { toApiErrorResponse } from '@/presentation/http/api-error-response';
import {
  createWorld,
  numbered,
  type World,
  type WorldInput,
} from './generation-harness.testing';
import { SearchArtistsUseCase } from './search-artists.use-case';

type LastFmMethod = Exclude<keyof World['discovery'], 'isConfigured'>;

type Flow = {
  name: string;
  input: WorldInput;
  limited: LastFmMethod;
  run: (world: World) => Promise<unknown>;
};

const REGION: MusicRegion = 'argentina';

const rateLimit = () =>
  new DiscoveryProviderError({
    operation: 'test',
    httpStatus: 429,
    lastFmErrorCode: 29,
    category: 'rate_limited',
    retryable: false,
    retryAfterSeconds: 60,
  });

const chart = (artists: string[]) =>
  artists.map((artistName) => ({ artistName, trackName: `${artistName} One` }));

function artistMix(world: World, names: string[]) {
  return world.artistMix.execute({
    kind: 'artist_mix',
    artistIds: names.map((name) => world.artistId(name)),
    artists: names.map((name) => world.snapshot(name)),
    tracksPerSeed: 3,
    popularity: PopularityMode.POPULAR,
  });
}

function genreMix(world: World, filters = emptySelectionFilters()) {
  return world.genreMix.execute({
    kind: 'genre_mix',
    genreIds: ['rock', 'jazz'],
    tracksPerSeed: 4,
    popularity: PopularityMode.POPULAR,
    filters,
  });
}

function discoverArtist(world: World) {
  return world.discover.execute({
    kind: 'discover_artist',
    artistId: world.artistId('Xylograph'),
    artist: world.snapshot('Xylograph'),
    targetTrackCount: 6,
    popularity: PopularityMode.POPULAR,
  });
}

function discoverTrack(world: World) {
  const seed = world.trackSnapshot('Xylograph', 'Root Song');
  return world.discover.execute({
    kind: 'discover_track',
    trackId: seed.id,
    track: seed,
    targetTrackCount: 6,
    popularity: PopularityMode.POPULAR,
  });
}

const FLOWS: Flow[] = [
  {
    name: 'Artist Mix',
    input: { artists: ['Zephyrine', 'Quillon'] },
    limited: 'getTopTracksForArtist',
    run: (world) => artistMix(world, ['Zephyrine', 'Quillon']),
  },
  {
    name: 'Genre Mix on its tag chart',
    input: {},
    limited: 'getTopTracksForTag',
    run: genreMix,
  },
  {
    name: 'Genre Mix on its seed-artist fallback',
    input: {},
    limited: 'getTopArtistsForTag',
    run: genreMix,
  },
  {
    name: 'regional Genre Mix on the region ranking',
    input: {},
    limited: 'getTopArtistsForTag',
    run: (world) =>
      genreMix(world, { ...emptySelectionFilters(), region: REGION }),
  },
  {
    name: 'regional Genre Mix on artist tags',
    input: { tagArtists: { argentina: [{ name: 'Marlowe' }] } },
    limited: 'getTopTagsForArtist',
    run: (world) =>
      genreMix(world, { ...emptySelectionFilters(), region: REGION }),
  },
  {
    name: 'regional Genre Mix on artist charts',
    input: {
      tagArtists: { argentina: [{ name: 'Marlowe' }] },
      artistTags: {
        Marlowe: [
          { name: 'rock', count: 100 },
          { name: 'jazz', count: 100 },
        ],
      },
    },
    limited: 'getTopTracksForArtist',
    run: (world) =>
      genreMix(world, { ...emptySelectionFilters(), region: REGION }),
  },
  {
    name: 'female-vocals Genre Mix',
    input: { tagCharts: { rock: chart(['Zephyrine']) } },
    limited: 'getTopTagsForArtist',
    run: (world) =>
      genreMix(world, { ...emptySelectionFilters(), femaleVocals: true }),
  },
  {
    name: 'Discover by artist on similar artists',
    input: { artists: ['Xylograph'] },
    limited: 'getSimilarArtists',
    run: discoverArtist,
  },
  {
    name: 'Discover by artist on artist charts',
    input: {
      artists: ['Xylograph'],
      similarArtists: ['Zephyrine', 'Quillon'],
    },
    limited: 'getTopTracksForArtist',
    run: discoverArtist,
  },
  {
    name: 'Discover by track on similar tracks',
    input: {},
    limited: 'getSimilarTracks',
    run: discoverTrack,
  },
  {
    name: 'Discover by track on its similar-artist fallback',
    input: {},
    limited: 'getSimilarArtists',
    run: discoverTrack,
  },
  {
    name: 'Discover by track on the seed-artist fallback',
    input: {},
    limited: 'getTopTracksForArtist',
    run: discoverTrack,
  },
  {
    name: 'Discover by track on the supplement',
    input: {
      similarTracks: numbered('Act', 4).map((artistName) => ({
        artistName,
        name: `${artistName} Lantern`,
      })),
    },
    limited: 'getSimilarArtists',
    run: discoverTrack,
  },
];

describe('a Last.fm rate limit during generation', () => {
  beforeAll(() => {
    Logger.overrideLogger(false);
  });

  it.each(FLOWS)(
    'ends $name with no other provider or Last.fm lookup',
    async ({ input, limited, run }) => {
      const world = createWorld(input);
      let searchesAtLimit: number | null = null;
      (world.discovery[limited] as jest.Mock).mockImplementation(() => {
        searchesAtLimit ??= world.catalog.searchTracks.mock.calls.length;
        return Promise.reject(rateLimit());
      });

      await expect(run(world)).rejects.toMatchObject({
        code: 'DISCOVERY_RATE_LIMITED',
      });

      expect(world.discovery[limited]).toHaveBeenCalled();
      expect(world.catalog.searchTracks).toHaveBeenCalledTimes(
        searchesAtLimit ?? -1,
      );
    },
  );

  it('fails similar-artist suggestions with the rate limit, not a generic error', async () => {
    const world = createWorld();
    world.discovery.getSimilarArtists.mockRejectedValue(rateLimit());
    const search = new SearchArtistsUseCase(
      { forMarket: () => world.catalog },
      world.discovery,
    );

    await expect(
      search.exploreSimilar({ seedName: 'Cher' }),
    ).rejects.toMatchObject({ code: 'DISCOVERY_RATE_LIMITED' });
  });

  it('answers 429 with the wait, and marks AI generations as provider unavailable', () => {
    expect(toApiErrorResponse(rateLimit())).toEqual({
      statusCode: 429,
      code: 'DISCOVERY_RATE_LIMITED',
      message: expect.any(String) as string,
      details: { retryAfterSeconds: 60 },
    });
    expect(describeAiGenerationFailure(rateLimit())).toEqual({
      code: 'DISCOVERY_RATE_LIMITED',
      category: 'provider_unavailable',
      retryAfterSeconds: 60,
      seedNotFound: null,
    });
  });
});

describe.each([
  ['credentials_rejected' as const, 403, 10],
  ['access_denied' as const, 403, null],
  ['quota_unavailable' as const, null, null],
])('a Last.fm %s failure', (category, httpStatus, lastFmErrorCode) => {
  beforeAll(() => {
    Logger.overrideLogger(false);
  });

  const halt = () =>
    new DiscoveryProviderError({
      operation: 'test',
      httpStatus,
      lastFmErrorCode,
      category,
      retryable: false,
    });

  it.each(FLOWS)(
    'ends $name with no other provider or Last.fm lookup',
    async ({ input, limited, run }) => {
      const world = createWorld(input);
      let searchesAtHalt: number | null = null;
      (world.discovery[limited] as jest.Mock).mockImplementation(() => {
        searchesAtHalt ??= world.catalog.searchTracks.mock.calls.length;
        return Promise.reject(halt());
      });

      await expect(run(world)).rejects.toMatchObject({
        code: 'DISCOVERY_UNAVAILABLE',
      });

      expect(world.discovery[limited]).toHaveBeenCalled();
      expect(world.catalog.searchTracks).toHaveBeenCalledTimes(
        searchesAtHalt ?? -1,
      );
    },
  );

  it('answers 503 and marks AI generations as provider unavailable', () => {
    expect(toApiErrorResponse(halt())).toEqual({
      statusCode: 503,
      code: 'DISCOVERY_UNAVAILABLE',
      message: expect.any(String) as string,
    });
    expect(describeAiGenerationFailure(halt())).toMatchObject({
      code: 'DISCOVERY_UNAVAILABLE',
      category: 'provider_unavailable',
    });
  });
});

describe('Last.fm switched off', () => {
  beforeAll(() => {
    Logger.overrideLogger(false);
  });

  const disabled = () =>
    new DiscoveryProviderError({
      operation: 'availability',
      httpStatus: null,
      lastFmErrorCode: null,
      category: 'disabled',
      retryable: false,
    });

  it.each(FLOWS)(
    'ends $name before any Spotify or Last.fm lookup',
    async ({ input, run }) => {
      const world = createWorld(input);
      world.discovery.assertAvailable.mockImplementation(() => {
        throw disabled();
      });

      await expect(run(world)).rejects.toMatchObject({
        code: 'DISCOVERY_UNAVAILABLE',
      });

      for (const call of Object.values(world.catalog)) {
        expect(call).not.toHaveBeenCalled();
      }
    },
  );

  it('answers 503 and marks AI generations as provider unavailable', () => {
    expect(toApiErrorResponse(disabled())).toEqual({
      statusCode: 503,
      code: 'DISCOVERY_UNAVAILABLE',
      message: expect.any(String) as string,
    });
    expect(describeAiGenerationFailure(disabled())).toMatchObject({
      code: 'DISCOVERY_UNAVAILABLE',
      category: 'provider_unavailable',
    });
  });
});
