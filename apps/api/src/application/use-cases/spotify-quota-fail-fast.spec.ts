import { PopularityMode } from '@melofuse/contracts';
import { Logger } from '@nestjs/common';
import { __resetSpotifyRateLimitForTests } from '@/infrastructure/spotify/spotify-rate-limit';
import type { SimulatedSpotifyReply } from '@/infrastructure/spotify/spotify-catalog.fake.testing';
import { SpotifyQuotaService } from '@/infrastructure/spotify/spotify-quota.service';
import {
  createWorld,
  type World,
  type WorldInput,
} from './generation-harness.testing';

const START = new Date('2026-12-16T12:00:00.000Z');
const RETRY_AFTER_SECONDS = 120;
const DEFAULT_COOLDOWN_SECONDS = 20;

const QUOTA_EXCEEDED: SimulatedSpotifyReply = {
  status: 429,
  headers: { 'retry-after': String(RETRY_AFTER_SECONDS) },
  body: {
    error: {
      status: 429,
      message: 'Too many requests',
      reason: 'QUOTA_EXCEEDED',
    },
  },
};

type Generated = { tracks: readonly unknown[] };

type Flow = {
  name: string;
  input: () => WorldInput;
  run: (world: World) => Promise<Generated>;
};

const artistMix = (world: World, names: readonly string[]) =>
  world.artistMix.execute({
    kind: 'artist_mix',
    artistIds: names.map(world.artistId),
    artists: names.map(world.snapshot),
    tracksPerSeed: 3,
    popularity: PopularityMode.POPULAR,
  });

const genreMix = (world: World) =>
  world.genreMix.execute({
    kind: 'genre_mix',
    genreIds: ['rock'],
    tracksPerSeed: 4,
    popularity: PopularityMode.POPULAR,
  });

const songs = (prefix: string) => [
  `${prefix} Lantern`,
  `${prefix} Harbour`,
  `${prefix} Meridian`,
];

const ARTIST_MIX_CHARTS: Flow = {
  name: 'Artist Mix from Last.fm charts',
  input: () => ({
    artistCharts: { Zephyrine: songs('Amber'), Quillon: songs('Cobalt') },
  }),
  run: (world) => artistMix(world, ['Zephyrine', 'Quillon']),
};

const ARTIST_MIX_SEARCH_FALLBACK: Flow = {
  name: 'Artist Mix with the search fallback on the first artist',
  input: () => ({
    artistCharts: { Zephyrine: [], Quillon: songs('Cobalt') },
    searchTracks: { Zephyrine: songs('Amber') },
  }),
  run: (world) => artistMix(world, ['Zephyrine', 'Quillon']),
};

const GENRE_MIX_CHART: Flow = {
  name: 'Genre Mix from the tag chart',
  input: () => ({
    tagCharts: {
      rock: ['Zephyrine', 'Quillon', 'Vantablue', 'Ossuary'].map((name) => ({
        artistName: name,
        trackName: `${name} Lantern`,
      })),
    },
  }),
  run: genreMix,
};

const GENRE_MIX_SEED_ARTIST_FALLBACK: Flow = {
  name: 'Genre Mix with the seed-artist search fallback',
  input: () => ({
    tagArtists: { rock: [{ name: 'Zephyrine' }, { name: 'Quillon' }] },
    searchTracks: { Zephyrine: songs('Amber'), Quillon: songs('Cobalt') },
  }),
  run: genreMix,
};

const DISCOVER_ARTIST: Flow = {
  name: 'Discover Artist',
  input: () => ({
    artists: ['Xylograph'],
    similarArtists: ['Zephyrine', 'Quillon'],
    artistCharts: { Zephyrine: songs('Amber'), Quillon: songs('Cobalt') },
  }),
  run: (world) =>
    world.discover.execute({
      kind: 'discover_artist',
      artistId: world.artistId('Xylograph'),
      artist: world.snapshot('Xylograph'),
      targetTrackCount: 6,
      popularity: PopularityMode.POPULAR,
    }),
};

const DISCOVER_TRACK: Flow = {
  name: 'Discover Track',
  input: () => ({
    similarTracks: ['Zephyrine', 'Quillon', 'Vantablue', 'Ossuary'].map(
      (artistName) => ({ artistName, name: `${artistName} Lantern` }),
    ),
  }),
  run: (world) => {
    const seed = world.trackSnapshot('Xylograph', 'Root Song');
    return world.discover.execute({
      kind: 'discover_track',
      trackId: seed.id,
      track: seed,
      targetTrackCount: 4,
      popularity: PopularityMode.POPULAR,
    });
  },
};

const ARTIST_MIX_LAST_SEED_FALLBACK: Flow = {
  name: 'Artist Mix with the search fallback on its last artist',
  input: () => ({
    artistCharts: { Zephyrine: ['Amber Lantern'] },
    searchTracks: { Zephyrine: songs('Amber') },
  }),
  run: (world) => artistMix(world, ['Zephyrine']),
};

const GENRE_MIX_LAST_GENRE_FALLBACK: Flow = {
  name: 'Genre Mix with the seed-artist fallback on its last genre',
  input: () => ({
    tagCharts: {
      rock: ['Zephyrine', 'Quillon', 'Vantablue', 'Ossuary'].map((name) => ({
        artistName: name,
        trackName: `${name} Lantern`,
      })),
    },
    tagArtists: { jazz: [{ name: 'Marlowe' }, { name: 'Brisance' }] },
    searchTracks: { Marlowe: songs('Umber'), Brisance: songs('Indigo') },
  }),
  run: (world) =>
    world.genreMix.execute({
      kind: 'genre_mix',
      genreIds: ['rock', 'jazz'],
      tracksPerSeed: 4,
      popularity: PopularityMode.POPULAR,
    }),
};

const DISCOVER_ARTIST_SEARCH_FALLBACK: Flow = {
  name: 'Discover Artist with the search fallback on its last artist',
  input: () => ({
    artists: ['Xylograph'],
    similarArtists: ['Zephyrine', 'Quillon'],
    artistCharts: { Zephyrine: songs('Amber'), Quillon: ['Cobalt Lantern'] },
    unresolvable: new Set(['Amber Meridian']),
  }),
  run: DISCOVER_ARTIST.run,
};

const FLOWS = [
  ARTIST_MIX_CHARTS,
  ARTIST_MIX_SEARCH_FALLBACK,
  ARTIST_MIX_LAST_SEED_FALLBACK,
  GENRE_MIX_CHART,
  GENRE_MIX_SEED_ARTIST_FALLBACK,
  GENRE_MIX_LAST_GENRE_FALLBACK,
  DISCOVER_ARTIST,
  DISCOVER_ARTIST_SEARCH_FALLBACK,
  DISCOVER_TRACK,
];

function start(flow: Flow): World {
  return createWorld(flow.input(), {
    rateLimited: true,
    quota: new SpotifyQuotaService(),
  });
}

async function settle<T>(work: Promise<T>): Promise<PromiseSettledResult<T>> {
  let result: PromiseSettledResult<T> | undefined;
  void work.then(
    (value) => {
      result = { status: 'fulfilled', value };
    },
    (reason: unknown) => {
      result = { status: 'rejected', reason };
    },
  );
  while (!result) {
    await jest.advanceTimersByTimeAsync(500);
  }
  return result;
}

function describeOutcome(result: PromiseSettledResult<Generated>): string {
  if (result.status === 'fulfilled') {
    return `${result.value.tracks.length} tracks`;
  }
  return (result.reason as { code?: string }).code ?? String(result.reason);
}

function lastFmCalls(world: World): number {
  const { discovery } = world;
  return [
    discovery.getSimilarArtists,
    discovery.getSimilarTracks,
    discovery.getTopArtistsForTag,
    discovery.getTopTracksForTag,
    discovery.getTopTracksForArtist,
    discovery.getTopTagsForArtist,
  ].reduce((total, method) => total + method.mock.calls.length, 0);
}

async function throttle(
  world: World,
  reply: SimulatedSpotifyReply = QUOTA_EXCEEDED,
): Promise<number> {
  let throttledAt = 0;
  world.spotify.on(
    () => {
      throttledAt = Date.now();
      return true;
    },
    reply,
    1,
  );
  await settle(world.catalog.searchArtists(`probe ${Date.now()}`, 1));
  expect(throttledAt).toBeGreaterThan(0);
  return throttledAt;
}

beforeAll(() => {
  Logger.overrideLogger(false);
});

beforeEach(() => {
  jest.useFakeTimers({ now: START });
  __resetSpotifyRateLimitForTests();
});

afterEach(() => {
  __resetSpotifyRateLimitForTests();
  jest.useRealTimers();
});

describe('a 429 during generation', () => {
  const QUOTA = 'SPOTIFY_QUOTA_EXCEEDED';

  it.each<[string, Flow, string[]]>([
    [ARTIST_MIX_CHARTS.name, ARTIST_MIX_CHARTS, Array<string>(6).fill(QUOTA)],
    [
      ARTIST_MIX_SEARCH_FALLBACK.name,
      ARTIST_MIX_SEARCH_FALLBACK,
      Array<string>(4).fill(QUOTA),
    ],
    [
      ARTIST_MIX_LAST_SEED_FALLBACK.name,
      ARTIST_MIX_LAST_SEED_FALLBACK,
      Array<string>(2).fill(QUOTA),
    ],
    [GENRE_MIX_CHART.name, GENRE_MIX_CHART, Array<string>(4).fill(QUOTA)],
    [
      GENRE_MIX_SEED_ARTIST_FALLBACK.name,
      GENRE_MIX_SEED_ARTIST_FALLBACK,
      Array<string>(4).fill(QUOTA),
    ],
    [
      GENRE_MIX_LAST_GENRE_FALLBACK.name,
      GENRE_MIX_LAST_GENRE_FALLBACK,
      Array<string>(8).fill(QUOTA),
    ],
    [DISCOVER_ARTIST.name, DISCOVER_ARTIST, Array<string>(9).fill(QUOTA)],
    [
      DISCOVER_ARTIST_SEARCH_FALLBACK.name,
      DISCOVER_ARTIST_SEARCH_FALLBACK,
      Array<string>(9).fill(QUOTA),
    ],
    [DISCOVER_TRACK.name, DISCOVER_TRACK, Array<string>(5).fill(QUOTA)],
  ])(
    '%s sends nothing to Spotify after it, wherever it lands',
    async (_name, flow, expectedByPosition) => {
      const healthy = start(flow);
      const baseline = await settle(flow.run(healthy));
      expect(baseline.status).toBe('fulfilled');
      expect(healthy.spotify.violations).toEqual([]);
      const requestCount = healthy.spotify.calls.length;

      const outcomes: string[] = [];
      for (let position = 0; position < requestCount; position += 1) {
        __resetSpotifyRateLimitForTests();
        const world = start(flow);
        let seen = 0;
        let tokensAtThrottle = -1;
        world.spotify.on(
          () => {
            if (seen++ !== position) {
              return false;
            }
            tokensAtThrottle = world.spotify.getAccessToken.mock.calls.length;
            return true;
          },
          QUOTA_EXCEEDED,
          1,
        );

        const result = await settle(flow.run(world));

        expect({ position, sent: world.spotify.calls.length }).toEqual({
          position,
          sent: position + 1,
        });
        expect({
          position,
          tokens: world.spotify.getAccessToken.mock.calls.length,
        }).toEqual({ position, tokens: tokensAtThrottle });
        outcomes.push(describeOutcome(result));
      }

      expect(outcomes).toEqual(expectedByPosition);
    },
  );
});

describe('a quota error with nothing resolved yet', () => {
  it.each([
    ['looking up the first seed artist', 0],
    ['searching tracks for the first seed artist', 1],
  ])(
    'fails Genre Mix by itself when it arrives while %s',
    async (_stage, position) => {
      const flow = GENRE_MIX_SEED_ARTIST_FALLBACK;
      const world = createWorld(flow.input());
      let seen = 0;
      world.spotify.on(() => seen++ === position, QUOTA_EXCEEDED, 1);

      const result = await settle(flow.run(world));

      expect(describeOutcome(result)).toBe('SPOTIFY_QUOTA_EXCEEDED');
      expect(world.spotify.calls).toHaveLength(position + 1);
    },
  );
});

describe('a generation interrupted after it had already resolved tracks', () => {
  const flow = GENRE_MIX_SEED_ARTIST_FALLBACK;
  const throttleRequest = (
    world: World,
    position: number,
    reply: SimulatedSpotifyReply,
  ) => {
    let throttledAt = 0;
    let seen = 0;
    world.spotify.on(
      () => {
        if (seen++ !== position) {
          return false;
        }
        throttledAt = Date.now();
        return true;
      },
      reply,
      1,
    );
    return () => throttledAt;
  };

  it('fails with the quota error Spotify caused, not with the tracks it had', async () => {
    const world = start(flow);
    throttleRequest(world, 2, QUOTA_EXCEEDED);

    await expect(settle(flow.run(world))).resolves.toMatchObject({
      status: 'rejected',
      reason: {
        code: 'SPOTIFY_QUOTA_EXCEEDED',
        details: {
          retryAfterSeconds: RETRY_AFTER_SECONDS,
          retryAfterSource: 'spotify',
          reason: 'QUOTA_EXCEEDED',
        },
      },
    });
    expect(world.spotify.requests).toEqual([
      'search:artist:Zephyrine',
      'search:track:artist:"Zephyrine"',
      'search:artist:Quillon',
    ]);
  });

  it('fails as rate limited, with the local wait, when the 429 has no Retry-After', async () => {
    const world = start(flow);
    throttleRequest(world, 3, {
      status: 429,
      body: { error: { status: 429, message: 'Too many requests' } },
    });

    await expect(settle(flow.run(world))).resolves.toMatchObject({
      status: 'rejected',
      reason: {
        code: 'SPOTIFY_RATE_LIMITED',
        details: {
          retryAfterSeconds: DEFAULT_COOLDOWN_SECONDS,
          retryAfterSource: 'melofuse',
          reason: 'rate_limit',
        },
      },
    });
  });

  it('leaves nothing behind that makes the retry after the cooldown shorter', async () => {
    const world = start(flow);
    const throttledAt = throttleRequest(world, 2, QUOTA_EXCEEDED);
    await settle(flow.run(world));

    jest.setSystemTime(throttledAt() + RETRY_AFTER_SECONDS * 1000);

    expect(describeOutcome(await settle(flow.run(world)))).toBe('4 tracks');
  });

  it('is also interrupted by a 429 that another request received first', async () => {
    const world = start(flow);
    const search = world.catalog.searchArtists.getMockImplementation()!;
    world.spotify.on('search:artist:probe', QUOTA_EXCEEDED, 1);
    world.catalog.searchArtists.mockImplementation(async (name, limit) => {
      if (name === 'Quillon') {
        await search('probe', 1).catch(() => undefined);
      }
      return search(name, limit);
    });

    expect(describeOutcome(await settle(flow.run(world)))).toBe(
      'SPOTIFY_QUOTA_EXCEEDED',
    );
    expect(world.spotify.requests).toEqual([
      'search:artist:Zephyrine',
      'search:track:artist:"Zephyrine"',
      'search:artist:probe',
    ]);
  });
});

describe('a natural shortage of valid candidates', () => {
  it.each<[string, Flow, WorldInput, string]>([
    [
      'Artist Mix with one matching track and an empty search fallback',
      ARTIST_MIX_LAST_SEED_FALLBACK,
      { artistCharts: { Zephyrine: ['Amber Lantern'] } },
      '1 tracks',
    ],
    [
      'Genre Mix with a seed artist that has no tracks',
      GENRE_MIX_SEED_ARTIST_FALLBACK,
      {
        tagArtists: { rock: [{ name: 'Zephyrine' }, { name: 'Quillon' }] },
        searchTracks: { Zephyrine: songs('Amber'), Quillon: [] },
      },
      '2 tracks',
    ],
    [
      'Discover Artist with charts that run out',
      DISCOVER_ARTIST_SEARCH_FALLBACK,
      DISCOVER_ARTIST_SEARCH_FALLBACK.input(),
      '3 tracks',
    ],
  ])('%s is still a partial success', async (_name, flow, input, outcome) => {
    const world = start({ ...flow, input: () => input });

    expect(describeOutcome(await settle(flow.run(world)))).toBe(outcome);
    expect(world.spotify.violations).toEqual([]);
  });
});

describe('generation while a cooldown is active', () => {
  function expectCooldownError(
    result: PromiseSettledResult<Generated>,
    retryAfterSeconds: number,
  ) {
    expect(result).toMatchObject({
      status: 'rejected',
      reason: {
        code: 'SPOTIFY_QUOTA_EXCEEDED',
        details: {
          retryAfterSeconds,
          retryAfterSource: 'spotify',
          reason: 'QUOTA_EXCEEDED',
        },
      },
    });
  }

  it.each(FLOWS.map((flow) => [flow.name, flow] as const))(
    '%s sends nothing to Spotify on a cold cache',
    async (_name, flow) => {
      const world = start(flow);
      const throttledAt = await throttle(world);
      const sent = world.spotify.calls.length;
      jest.setSystemTime(throttledAt + 30_000);

      const result = await settle(flow.run(world));

      expectCooldownError(result, RETRY_AFTER_SECONDS - 30);
      expect(world.spotify.calls).toHaveLength(sent);
    },
  );

  it.each(FLOWS.map((flow) => [flow.name, flow] as const))(
    '%s does not succeed out of a warm cache',
    async (_name, flow) => {
      const world = start(flow);
      expect((await settle(flow.run(world))).status).toBe('fulfilled');
      const throttledAt = await throttle(world);
      const sent = world.spotify.calls.length;
      jest.setSystemTime(throttledAt + 30_000);

      const result = await settle(flow.run(world));

      expectCooldownError(result, RETRY_AFTER_SECONDS - 30);
      expect(world.spotify.calls).toHaveLength(sent);
    },
  );

  it.each(FLOWS.map((flow) => [flow.name, flow] as const))(
    '%s is refused before any catalog, token or Last.fm work',
    async (_name, flow) => {
      const world = start(flow);
      const throttledAt = await throttle(world);
      const tokens = world.spotify.getAccessToken.mock.calls.length;
      world.catalog.searchArtists.mockClear();
      jest.setSystemTime(throttledAt + 30_000);

      const result = await settle(flow.run(world));

      expectCooldownError(result, RETRY_AFTER_SECONDS - 30);
      for (const method of Object.values(world.catalog)) {
        expect(method).not.toHaveBeenCalled();
      }
      expect(world.spotify.getAccessToken).toHaveBeenCalledTimes(tokens);
      expect(lastFmCalls(world)).toBe(0);
    },
  );
});

describe('the catalog token while a cooldown is active', () => {
  type Call = [string, (world: World) => Promise<unknown>];
  const calls: Call[] = [
    ['searchArtists', (world) => world.catalog.searchArtists('Zephyrine', 10)],
    ['searchTracks', (world) => world.catalog.searchTracks('artist:"Quillon"')],
    [
      'resolveTrack',
      (world) => world.catalog.resolveTrack('Zephyrine', 'Amber Lantern'),
    ],
    [
      'getArtistsByIds',
      (world) => world.catalog.getArtistsByIds([world.artistId('Zephyrine')]),
    ],
    [
      'getTracksByIds',
      (world) =>
        world.catalog.getTracksByIds([
          world.track('Zephyrine', 'Amber Lantern').id,
        ]),
    ],
  ];

  it.each(calls)('is not requested by %s', async (_name, call) => {
    const world = start(ARTIST_MIX_CHARTS);
    const throttledAt = await throttle(world);
    const sent = world.spotify.calls.length;
    world.spotify.getAccessToken.mockClear();
    jest.setSystemTime(throttledAt + 30_000);

    await expect(settle(call(world))).resolves.toMatchObject({
      status: 'rejected',
      reason: {
        code: 'SPOTIFY_QUOTA_EXCEEDED',
        details: {
          retryAfterSeconds: RETRY_AFTER_SECONDS - 30,
          retryAfterSource: 'spotify',
          reason: 'QUOTA_EXCEEDED',
        },
      },
    });
    expect(world.spotify.getAccessToken).not.toHaveBeenCalled();
    expect(world.spotify.calls).toHaveLength(sent);
  });

  it.each(calls)(
    'is requested again by %s once the cooldown expires',
    async (_name, call) => {
      const world = start(ARTIST_MIX_CHARTS);
      const throttledAt = await throttle(world);
      world.spotify.getAccessToken.mockClear();
      jest.setSystemTime(throttledAt + RETRY_AFTER_SECONDS * 1000);

      expect((await settle(call(world))).status).toBe('fulfilled');
      expect(world.spotify.getAccessToken).toHaveBeenCalledTimes(1);
    },
  );
});

describe('recovery from a cooldown', () => {
  const flow = ARTIST_MIX_CHARTS;

  async function attemptAt(world: World, at: number) {
    jest.setSystemTime(at);
    return settle(flow.run(world));
  }

  it('blocks until Retry-After has fully elapsed and no longer', async () => {
    const world = start(flow);
    const throttledAt = await throttle(world);
    const expiry = throttledAt + RETRY_AFTER_SECONDS * 1000;
    const sent = world.spotify.calls.length;

    expect(describeOutcome(await attemptAt(world, expiry - 1))).toBe(
      'SPOTIFY_QUOTA_EXCEEDED',
    );
    expect(world.spotify.calls).toHaveLength(sent);
    expect(describeOutcome(await attemptAt(world, expiry))).toBe('6 tracks');
  });

  it('is not extended by the attempts it refuses', async () => {
    const world = start(flow);
    const throttledAt = await throttle(world);

    const waits: unknown[] = [];
    for (const elapsed of [10, 60, 90, 119]) {
      const result = await attemptAt(world, throttledAt + elapsed * 1000);
      waits.push(
        result.status === 'rejected'
          ? (result.reason as { details: { retryAfterSeconds: number } })
              .details.retryAfterSeconds
          : result.status,
      );
    }

    expect(waits).toEqual([110, 60, 30, 1]);
    expect(
      describeOutcome(
        await attemptAt(world, throttledAt + RETRY_AFTER_SECONDS * 1000),
      ),
    ).toBe('6 tracks');
  });

  it('uses the local default, and says so, when Spotify sends no Retry-After', async () => {
    const world = start(flow);
    const throttledAt = await throttle(world, {
      status: 429,
      body: { error: { status: 429, message: 'Too many requests' } },
    });
    const expiry = throttledAt + DEFAULT_COOLDOWN_SECONDS * 1000;

    await expect(attemptAt(world, throttledAt + 5_000)).resolves.toMatchObject({
      status: 'rejected',
      reason: {
        code: 'SPOTIFY_RATE_LIMITED',
        details: {
          retryAfterSeconds: DEFAULT_COOLDOWN_SECONDS - 5,
          retryAfterSource: 'melofuse',
          reason: 'rate_limit',
        },
      },
    });
    expect(describeOutcome(await attemptAt(world, expiry - 1))).toBe(
      'SPOTIFY_RATE_LIMITED',
    );
    expect(describeOutcome(await attemptAt(world, expiry))).toBe('6 tracks');
  });

  it('honors a Retry-After shorter than the local default exactly', async () => {
    const world = start(flow);
    const throttledAt = await throttle(world, {
      ...QUOTA_EXCEEDED,
      headers: { 'retry-after': '7' },
    });

    expect(describeOutcome(await attemptAt(world, throttledAt + 6_999))).toBe(
      'SPOTIFY_QUOTA_EXCEEDED',
    );
    expect(describeOutcome(await attemptAt(world, throttledAt + 7_000))).toBe(
      '6 tracks',
    );
  });

  it('re-arms with the new window on a second 429', async () => {
    const world = start(flow);
    const first = await throttle(world);
    jest.setSystemTime(first + RETRY_AFTER_SECONDS * 1000);
    const second = await throttle(world, {
      ...QUOTA_EXCEEDED,
      headers: { 'retry-after': '45' },
    });

    expect(describeOutcome(await attemptAt(world, second + 44_999))).toBe(
      'SPOTIFY_QUOTA_EXCEEDED',
    );
    expect(describeOutcome(await attemptAt(world, second + 45_000))).toBe(
      '6 tracks',
    );
  });

  it('does not remember a rate-limited resolution as a missing track', async () => {
    const world = start(flow);
    const [title] = songs('Amber');
    let throttledAt = 0;
    world.spotify.on(
      () => {
        throttledAt = Date.now();
        return true;
      },
      QUOTA_EXCEEDED,
      1,
    );
    const scope = { artistId: world.artistId('Zephyrine') };

    const refused = await settle(
      world.catalog.resolveTrack('Zephyrine', title, scope),
    );
    expect(refused.status).toBe('rejected');
    expect(world.spotify.cacheKeys()).toEqual([]);

    jest.setSystemTime(throttledAt + RETRY_AFTER_SECONDS * 1000);
    await expect(
      settle(world.catalog.resolveTrack('Zephyrine', title, scope)),
    ).resolves.toMatchObject({
      status: 'fulfilled',
      value: { name: title },
    });
  });
});

describe('requests already queued when the 429 arrives', () => {
  it('are refused locally instead of being sent', async () => {
    const world = start(ARTIST_MIX_CHARTS);
    world.spotify.on(() => true, QUOTA_EXCEEDED, 1);

    const results = await settle(
      Promise.allSettled([
        world.catalog.searchArtists('Zephyrine', 10),
        world.catalog.searchArtists('Quillon', 10),
        world.catalog.searchArtists('Vantablue', 10),
      ]),
    );

    expect(results).toMatchObject({
      status: 'fulfilled',
      value: Array(3).fill({
        status: 'rejected',
        reason: { code: 'SPOTIFY_QUOTA_EXCEEDED' },
      }),
    });
    expect(world.spotify.requests).toEqual(['search:artist:Zephyrine']);
  });
});
