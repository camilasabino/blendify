import { Logger, type INestApplication } from '@nestjs/common';
import { ConfigModule } from '@nestjs/config';
import { JwtService } from '@nestjs/jwt';
import { Test } from '@nestjs/testing';
import axios, { AxiosError, type InternalAxiosRequestConfig } from 'axios';
import cookieParser from 'cookie-parser';
import type { Server } from 'http';
import request from 'supertest';
import { TERMS_VERSION } from '@melofuse/contracts';
import { PLAYLIST_REPOSITORY } from '@/domain/repositories/playlist.repository.port';
import { USAGE_STATS_REPOSITORY } from '@/domain/repositories/usage-stats.repository.port';
import { USER_REPOSITORY } from '@/domain/repositories/user.repository.port';
import { User } from '@/domain/user/user.entity';
import { RedisCacheService } from '@/infrastructure/cache/redis-cache.service';
import { RedisConnection } from '@/infrastructure/cache/redis-connection';
import { memoryBudget } from '@/infrastructure/lastfm/lastfm-budget.testing';
import { LastFmCache } from '@/infrastructure/lastfm/lastfm-cache';
import { memoryLastFmCache } from '@/infrastructure/lastfm/lastfm-cache.testing';
import { LastFmRequestBudget } from '@/infrastructure/lastfm/lastfm-request-budget';
import { PrismaService } from '@/infrastructure/persistence/prisma.service';
import { GlobalExceptionFilter } from '@/presentation/filters/global-exception.filter';
import { createBodyParser } from '@/presentation/http/body-limits';
import { listenOnLoopback } from '@/presentation/http/loopback.testing';

const FRONTEND = 'http://localhost:5173';
const JWT_SECRET = 'containment-test-secret-0123456789abcdef';
const CACHED_MARKER = 'Synthetic Cached Artist';
const SPOTIFY_HOSTS = ['accounts.spotify.com', 'api.spotify.com'];
const LASTFM_HOST = 'ws.audioscrobbler.com';
const LASTFM_MARKER = 'Synthetic Neighbor';
const SIMILAR_ROUTE = 'GET /api/artists/similar?name=Synthetic';
const AUTHORIZED = 'authorized-user';
const OUTSIDER = 'outsider-user';

const INDEPENDENT_ROUTES = [
  'GET /api/health',
  'GET /api/auth/spotify',
  'GET /api/auth/spotify/callback',
  'GET /api/auth/me',
  'POST /api/auth/logout',
  'GET /api/genres',
  'GET /api/genres/search',
  'GET /api/genres/explore',
  'DELETE /api/account',
  'DELETE /api/stats',
  'POST /api/terms/accept',
];

const ALLOWLISTED_ROUTES = [
  'GET /api/artists/search',
  'GET /api/artists/similar',
  'POST /api/artists/resolve',
  'POST /api/catalog/artwork',
  'GET /api/tracks/search',
  'POST /api/generate/mix',
  'POST /api/generate/discover',
  'POST /api/previews/mix',
  'POST /api/previews/discover',
  'GET /api/previews/:previewId',
  'POST /api/previews/:previewId/save',
  'POST /api/transfers',
  'POST /api/ai/sessions',
  'GET /api/ai/sessions/:sessionId',
  'POST /api/ai/sessions/:sessionId/clarification',
  'POST /api/ai/sessions/:sessionId/generate',
  'POST /api/ai/sessions/:sessionId/cancel',
  'POST /api/ai/sessions/:sessionId/publish',
  'POST /api/ai/sessions/:sessionId/transfer',
  'POST /api/ai/sessions/:sessionId/refinements',
  'POST /api/ai/sessions/:sessionId/refinements/:refinementId/apply',
  'POST /api/ai/sessions/:sessionId/refinements/:refinementId/dismiss',
  'GET /api/playlists',
  'POST /api/playlists/availability',
  'POST /api/playlists/bulk',
  'GET /api/playlists/:id',
  'GET /api/playlists/:id/cover',
  'POST /api/playlists/:id/publication/remove',
  'DELETE /api/playlists/:id',
  'GET /api/stats',
  'GET /api/stats/artist-images',
  'GET /api/player/devices',
  'POST /api/player/play',
];

type Method = 'get' | 'post' | 'patch' | 'delete';
type Env = Record<string, string | undefined>;

const BASE_ENV: Env = {
  NODE_ENV: 'test',
  FRONTEND_URL: FRONTEND,
  JWT_SECRET,
  SPOTIFY_CLIENT_ID: 'synthetic-client',
  SPOTIFY_CLIENT_SECRET: 'synthetic-secret',
  SPOTIFY_REDIRECT_URI: 'http://127.0.0.1:3000/api/auth/spotify/callback',
  SPOTIFY_SCOPES: 'playlist-read-private',
  SPOTIFY_TOKEN_ENCRYPTION_KEY: Buffer.alloc(32, 3).toString('base64'),
  SPOTIFY_CATALOG_MARKET: 'AR',
  LASTFM_API_KEY: 'synthetic-lastfm-key',
};

const ACCESS_KEYS = [
  'GUEST_SPOTIFY_ACCESS_ENABLED',
  'SPOTIFY_ALLOWED_USER_IDS',
  'GUEST_TRANSFER_ENABLED',
  'AI_SERVICE_URL',
  'AI_SERVICE_TOKEN',
];

const AI_ENABLED: Env = {
  AI_SERVICE_URL: 'http://ai.invalid',
  AI_SERVICE_TOKEN: 'synthetic-ai-service-token',
};

const RESTRICTED: Env = {
  GUEST_SPOTIFY_ACCESS_ENABLED: 'false',
  SPOTIFY_ALLOWED_USER_IDS: ` spotify-${AUTHORIZED} , `,
};

const originalEnv = { ...process.env };
const originalAdapter = axios.defaults.adapter;
const outbound: string[] = [];

function fakeBody(host: string, path: string, config: { params?: unknown }) {
  if (host === 'accounts.spotify.com' && path === '/api/token') {
    const form = new URLSearchParams(
      String((config as { data?: unknown }).data),
    );
    if (form.get('grant_type') === 'client_credentials') {
      return {
        access_token: 'app-token',
        token_type: 'Bearer',
        expires_in: 3600,
      };
    }
    return form.get('code') === OUTSIDER
      ? { access_token: 'user-token', refresh_token: 'r', expires_in: 3600 }
      : null;
  }
  if (host === 'api.spotify.com' && path === '/v1/me') {
    return { id: `spotify-${OUTSIDER}`, display_name: 'Listener' };
  }
  if (host === 'api.spotify.com' && path === '/v1/search') {
    return {
      artists: {
        items: [
          {
            id: 'syntheticartist0000001',
            name: CACHED_MARKER,
            images: [{ url: 'https://images.example/synthetic.jpg' }],
            external_urls: { spotify: 'https://catalog.example/synthetic' },
          },
        ],
      },
      tracks: { items: [] },
    };
  }
  if (host === 'ai.invalid') {
    return {
      promptVersion: 'intent-v0',
      result: {
        outcome: 'interpreted',
        intent: {
          kind: 'artist_mix',
          artists: [CACHED_MARKER],
          genres: [],
          seedTracks: [],
          filters: {
            region: null,
            femaleVocals: false,
            releaseRange: null,
            excludeLive: false,
          },
          targetTrackCount: 10,
          targetDurationMinutes: null,
          mood: null,
          popularity: 'rarities',
          orderMode: 'random',
          excludeArtists: [],
          excludeTracks: [],
          unsupportedConstraints: [],
        },
      },
    };
  }
  if (host === LASTFM_HOST) {
    return {
      similarartists: { artist: [{ name: LASTFM_MARKER, match: '1' }] },
    };
  }
  return {};
}

function recordingAdapter(config: InternalAxiosRequestConfig) {
  const url = new URL(axios.getUri(config));
  outbound.push(url.host + url.pathname);
  const data = fakeBody(url.host, url.pathname, config);
  const response = {
    data,
    status: data === null ? 400 : 200,
    statusText: '',
    headers: {},
    config,
    request: {},
  };
  if (data === null) {
    return Promise.reject(
      new AxiosError('Bad request', 'ERR_BAD_REQUEST', config, {}, response),
    );
  }
  return Promise.resolve(response);
}

function lastFmCalls(): string[] {
  return outbound.filter((call) => call.startsWith(LASTFM_HOST));
}

function spotifyCalls(): string[] {
  return outbound.filter((call) =>
    SPOTIFY_HOSTS.some((host) => call.startsWith(host)),
  );
}

const disconnectedRedis = { isReady: () => false, readyClient: () => null };

function sharedCache() {
  return new RedisCacheService(disconnectedRedis as never, 'memory');
}

function userRepository(accepted: Record<string, string> = {}) {
  const versions = new Map<string, string>(
    Object.entries({
      [AUTHORIZED]: TERMS_VERSION,
      [OUTSIDER]: TERMS_VERSION,
      ...accepted,
    }),
  );

  return {
    findById: (id: string) =>
      Promise.resolve(
        id === AUTHORIZED || id === OUTSIDER
          ? User.create({
              id,
              spotifyId: `spotify-${id}`,
              displayName: 'Listener',
              termsVersion: versions.get(id),
            })
          : null,
      ),
    findBySpotifyId: (spotifyId: string) =>
      Promise.resolve(
        spotifyId === `spotify-${OUTSIDER}`
          ? User.create({
              id: OUTSIDER,
              spotifyId,
              displayName: 'Listener',
              termsVersion: versions.get(OUTSIDER),
            })
          : null,
      ),
    upsertWithTokens: jest.fn(),
    deleteById: jest.fn(() => Promise.resolve(true)),
    recordTermsAcceptance: jest.fn((id: string, version: string) => {
      versions.set(id, version);
      return Promise.resolve(true);
    }),
  };
}

function loadAppModule() {
  const forRoot = ConfigModule.forRoot.bind(ConfigModule);
  jest
    .spyOn(ConfigModule, 'forRoot')
    .mockImplementation(() => forRoot({ isGlobal: true, ignoreEnvFile: true }));
  return jest.requireActual<typeof import('./app.module')>('./app.module')
    .AppModule;
}

describe('Spotify public access containment', () => {
  let AppModule: ReturnType<typeof loadAppModule>;
  let apps: INestApplication[] = [];
  const stats = { resetStats: jest.fn(() => Promise.resolve()) };

  beforeAll(() => {
    jest.spyOn(Logger.prototype, 'log').mockImplementation(() => undefined);
    jest.spyOn(Logger.prototype, 'warn').mockImplementation(() => undefined);
    jest.spyOn(Logger.prototype, 'error').mockImplementation(() => undefined);
    axios.defaults.adapter = recordingAdapter;
    AppModule = loadAppModule();
  });

  beforeEach(() => {
    outbound.length = 0;
  });

  afterEach(async () => {
    await Promise.all(apps.map((app) => app.close()));
    apps = [];
    process.env = { ...originalEnv };
  });

  afterAll(() => {
    axios.defaults.adapter = originalAdapter;
    jest.restoreAllMocks();
  });

  async function boot(
    env: Env,
    cache = sharedCache(),
    users = userRepository(),
    playlists: object = {},
  ) {
    process.env = { ...originalEnv };
    for (const key of ACCESS_KEYS) {
      delete process.env[key];
    }
    for (const [key, value] of Object.entries({ ...BASE_ENV, ...env })) {
      if (value !== undefined) {
        process.env[key] = value;
      }
    }

    const module = await Test.createTestingModule({ imports: [AppModule] })
      .overrideProvider(PrismaService)
      .useValue({ $queryRaw: () => Promise.resolve([]) })
      .overrideProvider(RedisConnection)
      .useValue(disconnectedRedis)
      .overrideProvider(LastFmCache)
      .useValue(memoryLastFmCache())
      .overrideProvider(LastFmRequestBudget)
      .useValue(memoryBudget())
      .overrideProvider(RedisCacheService)
      .useValue(cache)
      .overrideProvider(USER_REPOSITORY)
      .useValue(users)
      .overrideProvider(PLAYLIST_REPOSITORY)
      .useValue(playlists)
      .overrideProvider(USAGE_STATS_REPOSITORY)
      .useValue(stats)
      .compile();

    const app = module.createNestApplication({ bodyParser: false });
    app.use(createBodyParser());
    app.use(cookieParser());
    app.useGlobalFilters(new GlobalExceptionFilter());
    await listenOnLoopback(app);
    apps.push(app);
    return app;
  }

  function send(
    app: INestApplication,
    route: string,
    options: { cookie?: string; key?: string; body?: object } = {},
  ) {
    const [verb, template] = route.split(' ');
    const path = template.replaceAll(/:\w+/g, 'abcdefghijklmnopqrstuv');
    let pending = request(app.getHttpServer() as Server)
      [verb.toLowerCase() as Method](path)
      .set('Origin', FRONTEND);
    if (options.cookie) {
      pending = pending.set('Cookie', options.cookie);
    }
    if (options.key) {
      pending = pending.set('X-Ai-Session-Key', options.key);
    }
    return options.body ? pending.send(options.body) : pending;
  }

  async function acceptedTermsCookie(app: INestApplication) {
    const response = await send(app, 'POST /api/terms/accept', {
      body: { version: TERMS_VERSION },
    }).expect(201);
    const header = response.headers['set-cookie'] as unknown as string[];
    return header[0].split(';')[0];
  }

  async function sessionCookie(sub: string, expiresIn = 3600) {
    const jwt = new JwtService({ secret: JWT_SECRET });
    const token = await jwt.signAsync(
      { sub, spotifyId: `spotify-${sub}` },
      { expiresIn },
    );
    return `melofuse_session=${token}`;
  }

  function registeredRoutes(app: INestApplication): string[] {
    const express = app.getHttpAdapter().getInstance() as {
      router: {
        stack: {
          route?: { path: string; methods: Record<string, boolean> };
        }[];
      };
    };
    return express.router.stack.flatMap(({ route }) =>
      route
        ? Object.keys(route.methods).map(
            (method) => `${method.toUpperCase()} ${route.path}`,
          )
        : [],
    );
  }

  it('classifies every registered route', async () => {
    const app = await boot({ ...RESTRICTED, ...AI_ENABLED });

    expect(registeredRoutes(app).sort()).toEqual(
      [...INDEPENDENT_ROUTES, ...ALLOWLISTED_ROUTES].sort(),
    );
  });

  describe.each([
    ['without a session', () => Promise.resolve(undefined)],
    [
      'with a forged cookie',
      () => Promise.resolve('melofuse_session=not-a-token'),
    ],
    ['with an expired session', () => sessionCookie(AUTHORIZED, -60)],
    ['with a deleted user session', () => sessionCookie('deleted-user')],
  ])('anonymous request %s', (_, cookieFor) => {
    it('is rejected by every allowlisted route without any outbound call', async () => {
      const app = await boot({
        ...RESTRICTED,
        ...AI_ENABLED,
        GUEST_TRANSFER_ENABLED: 'true',
      });
      const cookie = await cookieFor();

      for (const route of ALLOWLISTED_ROUTES) {
        const response = await send(app, route, { cookie, body: {} });
        expect([
          route,
          response.status,
          (response.body as { code?: string }).code,
        ]).toEqual([route, 401, 'SPOTIFY_ACCESS_RESTRICTED']);
      }
      expect(outbound).toEqual([]);
    });

    it('never reaches Spotify or Last.fm through an independent route', async () => {
      const app = await boot(RESTRICTED);
      const cookie = await cookieFor();

      for (const route of INDEPENDENT_ROUTES) {
        const response = await send(app, route, { cookie });
        expect((response.body as { code?: string }).code).not.toBe(
          'SPOTIFY_ACCESS_RESTRICTED',
        );
      }
      expect(spotifyCalls()).toEqual([]);
      expect(lastFmCalls()).toEqual([]);
    });
  });

  it('keeps cached catalog content and existing Guest sessions out of reach', async () => {
    const cache = sharedCache();
    const open = await boot(
      { GUEST_SPOTIFY_ACCESS_ENABLED: 'true', ...AI_ENABLED },
      cache,
    );
    const termsCookie = await acceptedTermsCookie(open);
    const search = await send(open, 'GET /api/artists/search?q=synthetic', {
      cookie: termsCookie,
    }).expect(200);
    expect(JSON.stringify(search.body)).toContain(CACHED_MARKER);
    const created = await send(open, 'POST /api/ai/sessions', {
      cookie: termsCookie,
      body: { prompt: 'Synthetic request' },
    }).expect(201);
    const { sessionId, accessKey } = created.body as {
      sessionId: string;
      accessKey: string;
    };
    await send(open, `GET /api/ai/sessions/${sessionId}`, {
      cookie: termsCookie,
      key: accessKey,
    }).expect(200);

    const closed = await boot({ ...RESTRICTED, ...AI_ENABLED }, cache);
    outbound.length = 0;
    const denied = await send(
      closed,
      'GET /api/artists/search?q=synthetic',
    ).expect(401);
    expect(JSON.stringify(denied.body)).not.toContain(CACHED_MARKER);

    for (const route of [
      `GET /api/ai/sessions/${sessionId}`,
      `POST /api/ai/sessions/${sessionId}/generate`,
      `POST /api/ai/sessions/${sessionId}/refinements`,
      `POST /api/ai/sessions/${sessionId}/transfer`,
    ]) {
      const response = await send(closed, route, {
        key: accessKey,
        body: {},
      }).expect(401);
      expect(JSON.stringify(response.body)).not.toContain(CACHED_MARKER);
    }
    expect(outbound).toEqual([]);

    const authorized = await send(
      closed,
      'GET /api/artists/search?q=synthetic',
      { cookie: await sessionCookie(AUTHORIZED) },
    ).expect(200);
    expect(JSON.stringify(authorized.body)).toContain(CACHED_MARKER);
    expect(outbound).toEqual([]);
  });

  it('serves Last.fm similar artists to allowlisted accounts only, cached or not', async () => {
    const app = await boot(RESTRICTED);
    const anonymous = () => send(app, SIMILAR_ROUTE);
    const outsiderCookie = await sessionCookie(OUTSIDER);
    const outsider = () => send(app, SIMILAR_ROUTE, { cookie: outsiderCookie });

    await anonymous().expect(401);
    await outsider().expect(403);
    expect(outbound).toEqual([]);

    const allowed = await send(app, SIMILAR_ROUTE, {
      cookie: await sessionCookie(AUTHORIZED),
    }).expect(200);

    expect(allowed.body).toMatchObject({
      artists: [{ name: LASTFM_MARKER }],
      source: 'lastfm',
    });
    expect(lastFmCalls().length).toBeGreaterThan(0);
    expect(spotifyCalls()).toEqual([]);

    for (const denied of [await anonymous(), await outsider()]) {
      expect(denied.body).toMatchObject({
        code: 'SPOTIFY_ACCESS_RESTRICTED',
      });
      expect(JSON.stringify(denied.body)).not.toContain(LASTFM_MARKER);
    }
  });

  it('lets an allowlisted account use the catalog', async () => {
    const app = await boot(RESTRICTED);
    const cookie = await sessionCookie(AUTHORIZED);

    await send(app, 'GET /api/artists/search?q=synthetic', { cookie }).expect(
      200,
    );
    const me = await send(app, 'GET /api/auth/me', { cookie }).expect(200);

    expect(me.body).toMatchObject({ spotifyAccess: true });
    expect(spotifyCalls()).toContain('api.spotify.com/v1/search');
  });

  it('rejects artwork ids and oversized selections before calling Spotify', async () => {
    const playlists = { save: jest.fn(), update: jest.fn() };
    const app = await boot(
      RESTRICTED,
      sharedCache(),
      userRepository(),
      playlists,
    );
    const cookie = await sessionCookie(AUTHORIZED);
    const tooManyArtists = Array.from(
      { length: 13 },
      (_, index) => `artist${index}`,
    );
    const rejected = [
      { artistIds: ['../sade'], trackIds: [] },
      { artistIds: tooManyArtists, trackIds: [] },
      { artistIds: [], trackIds: ['track1', 'track2'] },
      { artistIds: ['sade'], trackIds: [], names: ['Sade'] },
    ];

    for (const body of rejected) {
      const response = await send(app, 'POST /api/catalog/artwork', {
        cookie,
        body,
      });
      expect(response.status).toBe(400);
      expect(response.body).toMatchObject({ code: 'VALIDATION_ERROR' });
    }

    const empty = await send(app, 'POST /api/catalog/artwork', {
      cookie,
      body: { artistIds: [], trackIds: [] },
    }).expect(200);
    expect(empty.body).toEqual({ artists: {}, tracks: {} });
    expect(spotifyCalls()).toEqual([]);
    expect(playlists.save).not.toHaveBeenCalled();
    expect(playlists.update).not.toHaveBeenCalled();
  });

  it('does not persist artwork metadata for an allowlisted lookup', async () => {
    const playlists = { save: jest.fn(), update: jest.fn() };
    const app = await boot(
      RESTRICTED,
      sharedCache(),
      userRepository(),
      playlists,
    );
    const cookie = await sessionCookie(AUTHORIZED);

    const response = await send(app, 'POST /api/catalog/artwork', {
      cookie,
      body: { artistIds: ['sade'], trackIds: ['track1'] },
    }).expect(200);

    expect(response.body).toEqual({ artists: {}, tracks: {} });
    expect(spotifyCalls()).toEqual(
      expect.arrayContaining([
        'api.spotify.com/v1/artists/sade',
        'api.spotify.com/v1/tracks/track1',
      ]),
    );
    expect(playlists.save).not.toHaveBeenCalled();
    expect(playlists.update).not.toHaveBeenCalled();
  });

  it('rejects a signed-in account outside the allowlist but keeps its exits open', async () => {
    const app = await boot({ ...RESTRICTED, ...AI_ENABLED });
    const cookie = await sessionCookie(OUTSIDER);

    for (const route of ALLOWLISTED_ROUTES) {
      const response = await send(app, route, { cookie, body: {} });
      expect([
        route,
        response.status,
        (response.body as { code?: string }).code,
      ]).toEqual([route, 403, 'SPOTIFY_ACCESS_RESTRICTED']);
    }
    const me = await send(app, 'GET /api/auth/me', { cookie }).expect(200);
    expect(me.body).toMatchObject({
      user: { id: OUTSIDER },
      spotifyAccess: false,
    });
    await send(app, 'POST /api/auth/logout', { cookie }).expect(201);
    await send(app, 'DELETE /api/stats', { cookie }).expect(200);
    await send(app, 'DELETE /api/account', { cookie }).expect(200);
    expect(outbound).toEqual([]);
  });

  it.each([
    ['unset', {}],
    ['empty', { GUEST_SPOTIFY_ACCESS_ENABLED: '' }],
  ])('fails closed when the access flag is %s', async (_, env) => {
    const app = await boot(env);

    await send(app, 'GET /api/artists/search?q=synthetic').expect(401);
    await send(app, 'GET /api/artists/search?q=synthetic', {
      cookie: await sessionCookie(AUTHORIZED),
    }).expect(403);
    expect(outbound).toEqual([]);
  });

  it('refuses to start with an invalid access flag', async () => {
    await expect(boot({ GUEST_SPOTIFY_ACCESS_ENABLED: 'yes' })).rejects.toThrow(
      'GUEST_SPOTIFY_ACCESS_ENABLED',
    );
  });

  it('keeps Create with AI and Soundiiz off for an authorized account under production settings', async () => {
    const app = await boot(RESTRICTED);
    const cookie = await sessionCookie(AUTHORIZED);

    for (const route of ALLOWLISTED_ROUTES.filter((candidate) =>
      candidate.includes('/api/ai/'),
    )) {
      const response = await send(app, route, { cookie, body: {} });
      expect([
        route,
        response.status,
        (response.body as { code?: string }).code,
      ]).toEqual([route, 503, 'AI_UNAVAILABLE']);
    }
    await send(app, 'POST /api/transfers', {
      cookie,
      body: { transferToken: 'synthetic' },
    }).expect(404);
    expect(outbound).toEqual([]);
  });

  it('only exchanges the OAuth code when an anonymous visitor completes sign-in', async () => {
    const app = await boot(RESTRICTED);

    const response = await send(
      app,
      'GET /api/auth/spotify/callback?code=bogus&state=s1',
      { cookie: 'oauth_state=s1' },
    ).expect(302);

    expect(response.headers.location).toBe(
      `${FRONTEND}/?auth_error=connection_failed`,
    );
    expect(spotifyCalls()).toEqual(['accounts.spotify.com/api/token']);
  });

  it('lets an excluded account whose session expired sign in only to delete itself', async () => {
    const users = userRepository();
    const app = await boot(RESTRICTED, sharedCache(), users);
    await send(app, 'DELETE /api/account', {
      cookie: await sessionCookie(OUTSIDER, -60),
    }).expect(401);

    const login = await send(
      app,
      `GET /api/auth/spotify/callback?code=${OUTSIDER}&state=s1`,
      { cookie: 'oauth_state=s1' },
    ).expect(302);
    const cookie = [login.headers['set-cookie']]
      .flat()
      .find((value) => value.startsWith('melofuse_session='))!
      .split(';')[0];

    await send(app, 'GET /api/artists/search?q=synthetic', { cookie }).expect(
      403,
    );
    await send(app, 'DELETE /api/account', { cookie }).expect(200);
    expect(users.deleteById).toHaveBeenCalledWith(OUTSIDER);
    expect(users.upsertWithTokens).not.toHaveBeenCalled();
    expect(spotifyCalls()).toEqual([
      'accounts.spotify.com/api/token',
      'api.spotify.com/v1/me',
    ]);
  });
});
