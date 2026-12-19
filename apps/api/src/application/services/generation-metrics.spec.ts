import { Logger } from '@nestjs/common';
import type { ConfigService } from '@nestjs/config';
import axios, { type AxiosAdapter, type AxiosResponse } from 'axios';
import { RedisCacheService } from '@/infrastructure/cache/redis-cache.service';
import type { RedisConnection } from '@/infrastructure/cache/redis-connection';
import {
  fakeClock,
  memoryBudget,
} from '@/infrastructure/lastfm/lastfm-budget.testing';
import { memoryLastFmCache } from '@/infrastructure/lastfm/lastfm-cache.testing';
import { LastFmClient } from '@/infrastructure/lastfm/lastfm.client';
import type { SpotifyTokenService } from '@/infrastructure/auth/spotify-token.service';
import { SpotifyApiClient } from '@/infrastructure/spotify/spotify-api.client';
import { SpotifyCatalogClient } from '@/infrastructure/spotify/spotify-catalog.client';
import { __resetSpotifyRateLimitForTests } from '@/infrastructure/spotify/spotify-rate-limit';
import { GenerationCancelledError } from '@/domain/errors/generation-cancelled.error';
import { runCancellable } from './generation-cancellation';
import { measureGeneration, recordProviderRequest } from './generation-metrics';
import { runWithRequestId } from './request-correlation';

type Reply = { status: number; data?: unknown; headers?: object };

const idle = {
  requests: 0,
  retries: 0,
  cacheHits: 0,
  cacheMisses: 0,
  errors: {},
};

let lines: string[];

function metrics(): unknown[] {
  return lines
    .map((line) => JSON.parse(line) as { event?: string })
    .filter((entry) => entry.event === 'generation.metrics');
}

function adapterFor(replies: Reply[]): AxiosAdapter {
  return (config) => {
    const reply = replies.shift();
    if (!reply) {
      throw new Error('unexpected request');
    }
    const response = {
      status: reply.status,
      statusText: String(reply.status),
      headers: reply.headers ?? {},
      data: reply.data ?? {},
      config,
    } as AxiosResponse;
    if (reply.status >= 400) {
      return Promise.reject(
        new axios.AxiosError(
          'request failed',
          'ERR_BAD_RESPONSE',
          config,
          undefined,
          response,
        ),
      );
    }
    return Promise.resolve(response);
  };
}

function memoryCache(): RedisCacheService {
  return new RedisCacheService({
    readyClient: () => null,
  } as unknown as RedisConnection);
}

beforeEach(() => {
  __resetSpotifyRateLimitForTests();
  lines = [];
  const capture = (message: unknown) => {
    lines.push(String(message));
  };
  jest.spyOn(Logger.prototype, 'log').mockImplementation(capture);
  jest.spyOn(Logger.prototype, 'warn').mockImplementation();
  jest.spyOn(Logger.prototype, 'error').mockImplementation();
  jest.spyOn(Logger.prototype, 'debug').mockImplementation();
});

afterEach(() => {
  jest.restoreAllMocks();
});

describe('metrics of a cancelled generation', () => {
  beforeEach(() => {
    lines = [];
    jest
      .spyOn(Logger.prototype, 'log')
      .mockImplementation((line: unknown) => void lines.push(String(line)));
  });

  afterEach(() => jest.restoreAllMocks());

  it.each([
    ['failed', () => Promise.reject(new GenerationCancelledError())],
    ['returned', () => Promise.resolve('partial')],
  ])('reports the outcome as cancelled when it %s', async (_label, run) => {
    const controller = new AbortController();
    controller.abort();

    await runCancellable(controller.signal, () =>
      measureGeneration('artist_mix', run),
    ).catch(() => undefined);

    expect(metrics()).toEqual([
      expect.objectContaining({ outcome: 'cancelled' }),
    ]);
    expect(metrics()[0]).not.toHaveProperty('errorCode');
  });
});

describe('measureGeneration', () => {
  it('emits one line with the kind, outcome, duration and request id', async () => {
    jest.spyOn(Date, 'now').mockReturnValueOnce(1_000).mockReturnValue(3_500);

    await runWithRequestId('req-1', () =>
      measureGeneration('genre_mix', () => Promise.resolve('ok')),
    );

    expect(metrics()).toEqual([
      {
        event: 'generation.metrics',
        requestId: 'req-1',
        kind: 'genre_mix',
        outcome: 'success',
        durationMs: 2_500,
        spotify: idle,
        lastfm: idle,
      },
    ]);
  });

  it('reports the error code of a failure and rethrows it', async () => {
    const failure = Object.assign(new Error('secret prompt text'), {
      code: 'NO_TRACKS_FOUND',
    });

    await expect(
      measureGeneration('artist_mix', () => Promise.reject(failure)),
    ).rejects.toBe(failure);

    expect(metrics()).toEqual([
      expect.objectContaining({
        outcome: 'failure',
        errorCode: 'NO_TRACKS_FOUND',
      }),
    ]);
    expect(lines.join('\n')).not.toContain('secret prompt text');
  });

  it.each([
    ['an error without a code', new Error('Radiohead')],
    [
      'a code that is free text',
      Object.assign(new Error('x'), { code: 'Radiohead - Creep' }),
    ],
    [
      'a code that is not a string',
      Object.assign(new Error('Radiohead'), { code: 42 }),
    ],
  ])('reports UNKNOWN for %s', async (_label, thrown) => {
    await expect(
      measureGeneration('artist_mix', () => Promise.reject(thrown)),
    ).rejects.toBe(thrown);

    expect(metrics()).toEqual([
      expect.objectContaining({ errorCode: 'UNKNOWN' }),
    ]);
    expect(lines.join('\n')).not.toContain('Radiohead');
  });

  it('reports a failure carried by the result', async () => {
    await measureGeneration(
      'ai_refinement',
      () => Promise.resolve({ code: 'CATALOG_UNAVAILABLE' }),
      (result) => result.code,
    );

    expect(metrics()).toEqual([
      expect.objectContaining({
        outcome: 'failure',
        errorCode: 'CATALOG_UNAVAILABLE',
      }),
    ]);
  });

  it('folds a nested scope into the outer generation', async () => {
    await measureGeneration('ai_generation', () =>
      measureGeneration('artist_mix', () => {
        recordProviderRequest('spotify');
        return Promise.resolve();
      }),
    );

    expect(metrics()).toEqual([
      expect.objectContaining({
        kind: 'ai_generation',
        spotify: { ...idle, requests: 1 },
      }),
    ]);
  });

  it('keeps concurrent generations separate', async () => {
    let releaseFirst!: () => void;
    const firstMayFinish = new Promise<void>((resolve) => {
      releaseFirst = resolve;
    });

    const first = measureGeneration('artist_mix', async () => {
      recordProviderRequest('spotify');
      await firstMayFinish;
      recordProviderRequest('spotify');
    });
    await measureGeneration('genre_mix', () => {
      recordProviderRequest('lastfm');
      return Promise.resolve();
    });
    releaseFirst();
    await first;

    expect(metrics()).toEqual([
      expect.objectContaining({
        kind: 'genre_mix',
        spotify: idle,
        lastfm: { ...idle, requests: 1 },
      }),
      expect.objectContaining({
        kind: 'artist_mix',
        spotify: { ...idle, requests: 2 },
        lastfm: idle,
      }),
    ]);
  });

  it('records nothing outside a generation', () => {
    recordProviderRequest('spotify');

    expect(metrics()).toEqual([]);
  });
});

describe('Spotify instrumentation', () => {
  function catalogWith(replies: Reply[]): SpotifyCatalogClient {
    const api = new SpotifyApiClient({} as SpotifyTokenService, {
      adapter: adapterFor(replies),
      sleep: () => Promise.resolve(),
    });
    return new SpotifyCatalogClient(
      api,
      {
        getAccessToken: () => Promise.resolve('secret-token'),
        invalidate: () => undefined,
      },
      'AR',
      memoryCache(),
    );
  }

  const found = {
    status: 200,
    data: { tracks: { items: [] } },
  };

  it('counts a request and a cache miss, then a cache hit without a request', async () => {
    const catalog = catalogWith([found]);

    await measureGeneration('artist_mix', () =>
      catalog.searchTracks('private query'),
    );
    await measureGeneration('artist_mix', () =>
      catalog.searchTracks('private query'),
    );

    expect(metrics()).toEqual([
      expect.objectContaining({
        spotify: { ...idle, requests: 1, cacheMisses: 1 },
      }),
      expect.objectContaining({ spotify: { ...idle, cacheHits: 1 } }),
    ]);
  });

  it('counts both attempts, the failed status and the retry', async () => {
    const catalog = catalogWith([{ status: 503 }, found]);

    await measureGeneration('artist_mix', () => catalog.searchTracks('q'));

    expect(metrics()).toEqual([
      expect.objectContaining({
        outcome: 'success',
        spotify: {
          ...idle,
          requests: 2,
          retries: 1,
          cacheMisses: 1,
          errors: { '503': 1 },
        },
      }),
    ]);
  });

  it('counts the re-authenticated attempt after a 401 as a retry', async () => {
    const catalog = catalogWith([{ status: 401 }, found]);

    await measureGeneration('artist_mix', () => catalog.searchTracks('q'));

    expect(metrics()).toEqual([
      expect.objectContaining({
        spotify: {
          ...idle,
          requests: 2,
          retries: 1,
          cacheMisses: 1,
          errors: { '401': 1 },
        },
      }),
    ]);
  });

  it('counts a local cooldown rejection as an error but not as a request', async () => {
    const catalog = catalogWith([
      { status: 429, headers: { 'retry-after': '60' } },
    ]);

    await measureGeneration('artist_mix', () =>
      catalog.searchTracks('first'),
    ).catch(() => undefined);
    await measureGeneration('artist_mix', () =>
      catalog.searchTracks('second'),
    ).catch(() => undefined);

    expect(metrics()).toEqual([
      expect.objectContaining({
        outcome: 'failure',
        errorCode: 'SPOTIFY_RATE_LIMITED',
        spotify: { ...idle, requests: 1, cacheMisses: 1, errors: { '429': 1 } },
      }),
      expect.objectContaining({
        outcome: 'failure',
        errorCode: 'SPOTIFY_RATE_LIMITED',
        spotify: { ...idle, cacheMisses: 1, errors: { local_cooldown: 1 } },
      }),
    ]);
  });

  it('never writes queries, results or tokens', async () => {
    const catalog = catalogWith([
      {
        status: 200,
        data: {
          tracks: {
            items: [
              {
                id: 'private-track-id',
                uri: 'spotify:track:private-track-id',
                name: 'Private Song',
                duration_ms: 1,
                artists: [{ id: 'private-artist-id', name: 'Private Artist' }],
              },
            ],
          },
        },
      },
    ]);

    await measureGeneration('artist_mix', () =>
      catalog.searchTracks('private query'),
    );

    const logged = lines.join('\n');
    expect(logged).not.toMatch(/private/i);
    expect(logged).not.toContain('secret-token');
  });
});

describe('Last.fm instrumentation', () => {
  function clientWith(replies: Reply[]): LastFmClient {
    jest.replaceProperty(axios.defaults, 'adapter', adapterFor(replies));
    return new LastFmClient(
      {
        get: (name: string) =>
          name === 'LASTFM_API_KEY' ? 'secret-key' : undefined,
      } as unknown as ConfigService,
      memoryLastFmCache(),
      memoryBudget(fakeClock()),
    );
  }

  const chart = {
    status: 200,
    data: {
      tracks: {
        track: [{ name: 'Private Song', artist: { name: 'Private Artist' } }],
      },
    },
  };

  it('counts a request and a cache miss, then a cache hit without a request', async () => {
    const client = clientWith([chart]);

    await measureGeneration('genre_mix', () =>
      client.getTopTracksForTag('private-tag'),
    );
    await measureGeneration('genre_mix', () =>
      client.getTopTracksForTag('private-tag'),
    );

    expect(metrics()).toEqual([
      expect.objectContaining({
        lastfm: { ...idle, requests: 1, cacheMisses: 1 },
      }),
      expect.objectContaining({ lastfm: { ...idle, cacheHits: 1 } }),
    ]);
    expect(lines.join('\n')).not.toMatch(/private|secret-key/i);
  });

  it('counts both attempts, the error category and the retry', async () => {
    const client = clientWith([{ status: 503 }, chart]);

    await measureGeneration('genre_mix', () =>
      client.getTopTracksForTag('jazz'),
    );

    expect(metrics()).toEqual([
      expect.objectContaining({
        outcome: 'success',
        lastfm: {
          ...idle,
          requests: 2,
          retries: 1,
          cacheMisses: 1,
          errors: { provider_server: 1 },
        },
      }),
    ]);
  });

  it('counts a non-retryable failure once', async () => {
    const client = clientWith([{ status: 429 }]);

    await measureGeneration('genre_mix', () =>
      client.getTopTracksForTag('jazz'),
    ).catch(() => undefined);

    expect(metrics()).toEqual([
      expect.objectContaining({
        outcome: 'failure',
        lastfm: {
          ...idle,
          requests: 1,
          cacheMisses: 1,
          errors: { rate_limited: 1 },
        },
      }),
    ]);
  });
});
