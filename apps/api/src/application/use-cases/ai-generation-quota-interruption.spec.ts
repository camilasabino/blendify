import { Logger } from '@nestjs/common';
import { AiIntentResolver } from '@/application/services/ai-intent-resolver.service';
import type { AiIntent } from '@/domain/ai/ai-intent';
import { findIntentClarification } from '@/domain/ai/ai-intent-rules';
import { EMPTY_AI_PRESERVATION } from '@/domain/ai/ai-intent-patch';
import {
  AI_SESSION_RECORD_VERSION,
  type AiSession,
} from '@/domain/ai/ai-session';
import type { AiSessionRepositoryPort } from '@/domain/repositories/ai-session.repository.port';
import { __resetSpotifyRateLimitForTests } from '@/infrastructure/spotify/spotify-rate-limit';
import { SpotifyQuotaService } from '@/infrastructure/spotify/spotify-quota.service';
import { AiAttemptRegistry } from '@/application/services/ai-attempt-registry';
import { GenerateAiPlaylistUseCase } from './generate-ai-playlist.use-case';
import { GeneratePlaylistUseCase } from './generate-playlist.use-case';
import { createWorld, type WorldInput } from './generation-harness.testing';

const TOKEN = 'session-token';
const RETRY_AFTER_SECONDS = 120;
const SESSION_TTL_MS = 30 * 60_000;

const songs = (prefix: string) => [
  `${prefix} Lantern`,
  `${prefix} Harbour`,
  `${prefix} Meridian`,
];

function intent(overrides: Partial<AiIntent>): AiIntent {
  return {
    kind: 'artist_mix',
    artists: [],
    genres: [],
    seedTracks: [],
    filters: {
      region: null,
      femaleVocals: false,
      releaseRange: null,
      excludeLive: false,
    },
    targetTrackCount: null,
    targetDurationMinutes: null,
    mood: null,
    popularity: null,
    orderMode: null,
    excludeArtists: [],
    excludeTracks: [],
    unsupportedConstraints: [],
    ...overrides,
  };
}

function sessionFor(reviewed: AiIntent): AiSession {
  const now = new Date();
  return {
    version: AI_SESSION_RECORD_VERSION,
    ownerUserId: null,
    originalPrompt: 'synthetic prompt',
    promptVersion: 'intent-v3',
    aiSafe: { intent: reviewed, preservation: EMPTY_AI_PRESERVATION },
    clarification: findIntentClarification(reviewed),
    execution: null,
    destination: null,
    refinementAttempts: 0,
    pendingRefinement: null,
    createdAt: now.toISOString(),
    updatedAt: now.toISOString(),
    expiresAt: new Date(now.getTime() + SESSION_TTL_MS).toISOString(),
  };
}

function sessionStore(initial: AiSession) {
  let stored = initial;
  const persist = (next: AiSession) => {
    stored = next;
  };
  const repository = {
    find: () => Promise.resolve(stored),
    save: (_token: string, next: AiSession) => {
      persist(next);
      return Promise.resolve();
    },
    saveGenerationOutcome: (_token: string, next: AiSession) => {
      persist(next);
      return Promise.resolve(true);
    },
    acquireGenerationLock: () => Promise.resolve('lease-1'),
    renewGenerationLock: () => Promise.resolve(true),
    releaseGenerationLock: () => Promise.resolve(),
  } as unknown as AiSessionRepositoryPort;
  return { repository, current: () => stored };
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

type Case = [string, AiIntent, WorldInput, string];

const CASES: Case[] = [
  [
    'Artist Mix',
    intent({ kind: 'artist_mix', artists: ['Zephyrine'] }),
    {
      artistCharts: { Zephyrine: ['Amber Lantern'] },
      searchTracks: { Zephyrine: songs('Amber') },
    },
    'search:track:artist:"Zephyrine"',
  ],
  [
    'Genre Mix',
    intent({ kind: 'genre_mix', genres: ['rock'] }),
    {
      tagArtists: { rock: [{ name: 'Zephyrine' }, { name: 'Quillon' }] },
      searchTracks: { Zephyrine: songs('Amber'), Quillon: songs('Cobalt') },
    },
    'search:artist:Quillon',
  ],
  [
    'Discover Artist',
    intent({ kind: 'discover_artist', artists: ['Xylograph'] }),
    {
      artists: ['Xylograph'],
      similarArtists: ['Zephyrine', 'Quillon'],
      artistCharts: { Zephyrine: songs('Amber'), Quillon: ['Cobalt Lantern'] },
      unresolvable: new Set(['Amber Meridian']),
    },
    'search:track:artist:"Quillon"',
  ],
  [
    'Discover Track',
    intent({
      kind: 'discover_track',
      seedTracks: [{ title: 'Root Song', artist: 'Xylograph' }],
    }),
    {
      artistCharts: { Xylograph: ['Root Song'] },
      similarTracks: ['Zephyrine', 'Quillon', 'Vantablue', 'Ossuary'].map(
        (artistName) => ({ artistName, name: `${artistName} Lantern` }),
      ),
    },
    'search:track:track:"Vantablue Lantern" artist:"Vantablue"',
  ],
];

beforeAll(() => {
  Logger.overrideLogger(false);
});

beforeEach(() => {
  jest.useFakeTimers({ now: new Date('2026-12-16T12:00:00.000Z') });
  __resetSpotifyRateLimitForTests();
});

afterEach(() => {
  __resetSpotifyRateLimitForTests();
  jest.useRealTimers();
});

describe.each(CASES)(
  'Create with AI over %s',
  (_flow, reviewed, input, throttledRequest) => {
    function build() {
      const world = createWorld(input, {
        rateLimited: true,
        quota: new SpotifyQuotaService(),
      });
      const store = sessionStore(sessionFor(reviewed));
      const generate = new GenerateAiPlaylistUseCase(
        store.repository,
        new AiIntentResolver({ forMarket: () => world.catalog }),
        new GeneratePlaylistUseCase(
          world.artistMix,
          world.genreMix,
          world.discover,
        ),
        new AiAttemptRegistry(),
      );
      return {
        world,
        store,
        run: () => settle(generate.execute({ token: TOKEN, userId: null })),
      };
    }

    it('generates when Spotify answers every request', async () => {
      const { world, store, run } = build();

      expect((await run()).status).toBe('fulfilled');
      expect(store.current().execution?.status).toBe('generated');
      expect(world.spotify.requests).toContain(throttledRequest);
    });

    it('records a rate-limited failure, and no playlist, when a 429 interrupts it', async () => {
      const { world, store, run } = build();
      world.spotify.on(
        throttledRequest,
        {
          status: 429,
          headers: { 'retry-after': String(RETRY_AFTER_SECONDS) },
          body: {
            error: {
              status: 429,
              message: 'Too many requests',
              reason: 'QUOTA_EXCEEDED',
            },
          },
        },
        1,
      );

      expect(await run()).toMatchObject({
        status: 'rejected',
        reason: { code: 'SPOTIFY_QUOTA_EXCEEDED' },
      });
      expect(store.current().execution).toMatchObject({
        status: 'generation_failed',
        failure: {
          code: 'SPOTIFY_QUOTA_EXCEEDED',
          category: 'provider_rate_limited',
          retryAfterSeconds: RETRY_AFTER_SECONDS,
          retryAfterSource: 'spotify',
        },
      });
      expect(world.spotify.requests.at(-1)).toBe(throttledRequest);
    });
  },
);
