import { TERMS_VERSION } from '@melofuse/contracts';
import { Controller, Get, Logger, type INestApplication } from '@nestjs/common';
import { ConfigModule } from '@nestjs/config';
import { APP_GUARD } from '@nestjs/core';
import { JwtModule, JwtService } from '@nestjs/jwt';
import { PassportModule } from '@nestjs/passport';
import { Test } from '@nestjs/testing';
import cookieParser from 'cookie-parser';
import type { Server } from 'http';
import request from 'supertest';
import { DeleteAccountUseCase } from '@/application/use-cases/delete-account.use-case';
import { ResetUserStatsUseCase } from '@/application/use-cases/reset-user-stats.use-case';
import { GetUserStatsUseCase } from '@/application/use-cases/get-user-stats.use-case';
import { GetStatsArtistImagesUseCase } from '@/application/use-cases/get-stats-artist-images.use-case';
import { SpotifyAccessPolicy } from '@/domain/access/spotify-access.policy';
import { USER_DATA_CACHE } from '@/domain/repositories/user-data-cache.port';
import {
  USER_REPOSITORY,
  type UserRepositoryPort,
} from '@/domain/repositories/user.repository.port';
import { User } from '@/domain/user/user.entity';
import { AuthService } from '@/infrastructure/auth/auth.service';
import { JwtStrategy } from '@/infrastructure/auth/jwt.strategy';
import { SpotifyAuthClient } from '@/infrastructure/spotify/spotify-auth.client';
import { GlobalExceptionFilter } from '@/presentation/filters/global-exception.filter';
import { OriginCsrfGuard } from '@/presentation/guards/origin-csrf.guard';
import { SpotifyAccessGuard } from '@/presentation/guards/spotify-access.guard';
import { TermsAcceptanceGuard } from '@/presentation/guards/terms-acceptance.guard';
import { createBodyParser } from '@/presentation/http/body-limits';
import { listenOnLoopback } from '@/presentation/http/loopback.testing';
import { inMemoryRequestLimitProviders } from '@/presentation/request-limits/request-limits.testing';
import { termsAcceptanceProviders } from '@/presentation/terms-acceptance.testing';
import { AccountController } from './account.controller';
import { AuthController } from './auth.controller';
import { StatsController } from './stats.controller';
import { TermsController } from './terms.controller';

const FRONTEND = 'http://localhost:5173';
const JWT_SECRET = 'terms-acceptance-test-secret-0123456789';
const CODE = 'authorization-code';

@Controller('api/probe')
class ProbeController {
  @Get()
  read() {
    return { ok: true };
  }
}

type Row = { termsVersion?: string; termsAcceptedAt?: Date };

function createWorld() {
  const rows = new Map<string, Row>([
    ['accepted', { termsVersion: TERMS_VERSION }],
    ['fresh', {}],
    ['stale', { termsVersion: '2025-01-01' }],
    ['outsider', {}],
  ]);
  const toUser = (id: string, row: Row) =>
    User.create({
      id,
      spotifyId: id === 'outsider' ? 'spotify-outsider' : `spotify-${id}`,
      displayName: 'Listener',
      termsVersion: row.termsVersion,
      termsAcceptedAt: row.termsAcceptedAt,
    });
  const users = {
    findById: jest.fn((id: string) => {
      const row = rows.get(id);
      return Promise.resolve(row ? toUser(id, row) : null);
    }),
    findBySpotifyId: jest.fn((spotifyId: string) => {
      const id = spotifyId.replace('spotify-', '');
      const row = rows.get(id);
      return Promise.resolve(row ? toUser(id, row) : null);
    }),
    deleteById: jest.fn((id: string) => Promise.resolve(rows.delete(id))),
    findAuthorization: jest.fn(() =>
      Promise.resolve({ status: 'none' as const }),
    ),
    deleteIfAuthorizationIs: jest.fn((id: string) =>
      Promise.resolve(rows.delete(id)),
    ),
    upsertWithTokens: jest.fn((input: { id: string; spotifyId: string }) => {
      const id = input.spotifyId.replace('spotify-', '');
      rows.set(id, rows.get(id) ?? {});
      return Promise.resolve(toUser(id, rows.get(id) as Row));
    }),
    recordTermsAcceptance: jest.fn(
      (id: string, version: string, acceptedAt: Date) => {
        const row = rows.get(id);
        if (!row) {
          return Promise.resolve(false);
        }
        row.termsVersion = version;
        row.termsAcceptedAt = acceptedAt;
        return Promise.resolve(true);
      },
    ),
  } satisfies UserRepositoryPort;
  return { rows, users };
}

async function createApp(
  world: ReturnType<typeof createWorld>,
  access = new SpotifyAccessPolicy(true, new Set()),
): Promise<INestApplication> {
  const module = await Test.createTestingModule({
    imports: [
      ConfigModule.forRoot({
        ignoreEnvFile: true,
        load: [
          () => ({
            FRONTEND_URL: FRONTEND,
            JWT_SECRET,
            SPOTIFY_CLIENT_ID: 'client-1',
          }),
        ],
      }),
      PassportModule.register({ defaultStrategy: 'jwt' }),
      JwtModule.register({
        secret: JWT_SECRET,
        signOptions: { algorithm: 'HS256' },
        verifyOptions: { algorithms: ['HS256'] },
      }),
    ],
    controllers: [
      ProbeController,
      TermsController,
      AuthController,
      AccountController,
      StatsController,
    ],
    providers: [
      AuthService,
      JwtStrategy,
      DeleteAccountUseCase,
      ...termsAcceptanceProviders(),
      ...inMemoryRequestLimitProviders(),
      { provide: SpotifyAccessPolicy, useValue: access },
      { provide: APP_GUARD, useClass: OriginCsrfGuard },
      { provide: APP_GUARD, useClass: SpotifyAccessGuard },
      { provide: APP_GUARD, useClass: TermsAcceptanceGuard },
      { provide: USER_REPOSITORY, useValue: world.users },
      { provide: USER_DATA_CACHE, useValue: { purgeOwner: jest.fn() } },
      {
        provide: SpotifyAuthClient,
        useValue: {
          getAuthorizationUrl: jest.fn(),
          exchangeCode: jest.fn(() =>
            Promise.resolve({
              accessToken: 'access',
              refreshToken: 'refresh',
              expiresIn: 3600,
            }),
          ),
          getProfile: jest.fn(() =>
            Promise.resolve({
              spotifyId: 'spotify-fresh',
              displayName: 'Listener',
            }),
          ),
        },
      },
      { provide: GetUserStatsUseCase, useValue: { execute: jest.fn() } },
      {
        provide: ResetUserStatsUseCase,
        useValue: { execute: jest.fn(() => Promise.resolve()) },
      },
      {
        provide: GetStatsArtistImagesUseCase,
        useValue: { execute: jest.fn() },
      },
    ],
  }).compile();

  const app = module.createNestApplication({
    logger: false,
    bodyParser: false,
  });
  app.use(createBodyParser());
  app.use(cookieParser());
  app.useGlobalFilters(new GlobalExceptionFilter());
  await listenOnLoopback(app);
  return app;
}

async function sessionCookie(sub: string): Promise<string> {
  const token = await new JwtService({ secret: JWT_SECRET }).signAsync(
    { sub, spotifyId: `spotify-${sub}` },
    { expiresIn: 3600 },
  );
  return `melofuse_session=${token}`;
}

describe('Terms of Use acceptance', () => {
  let app: INestApplication;
  let world: ReturnType<typeof createWorld>;

  function call(
    method: 'get' | 'post' | 'delete',
    path: string,
    cookie?: string,
  ) {
    let pending = request(app.getHttpServer() as Server)[method](path);
    if (method !== 'get') {
      pending = pending.set('Origin', FRONTEND);
    }
    return cookie ? pending.set('Cookie', cookie) : pending;
  }

  function setCookies(response: request.Response): string[] {
    const header = response.headers['set-cookie'] as unknown;
    return Array.isArray(header) ? (header as string[]) : [];
  }

  beforeAll(() => {
    jest.spyOn(Logger.prototype, 'warn').mockImplementation(() => undefined);
  });

  beforeEach(async () => {
    world = createWorld();
    app = await createApp(world);
  });

  afterEach(async () => {
    await app.close();
  });

  afterAll(() => {
    jest.restoreAllMocks();
  });

  describe('enforcement', () => {
    it('rejects an anonymous request that has not accepted', async () => {
      const response = await call('get', '/api/probe').expect(403);

      expect(response.body).toMatchObject({
        code: 'TERMS_ACCEPTANCE_REQUIRED',
        details: { version: TERMS_VERSION },
      });
    });

    it.each([
      ['has never accepted', 'fresh'],
      ['accepted an older version', 'stale'],
    ])('rejects an account that %s', async (_, id) => {
      const response = await call(
        'get',
        '/api/probe',
        await sessionCookie(id),
      ).expect(403);

      expect(response.body).toMatchObject({
        code: 'TERMS_ACCEPTANCE_REQUIRED',
      });
    });

    it('lets an account that accepted the current version through', async () => {
      await call('get', '/api/probe', await sessionCookie('accepted')).expect(
        200,
      );
    });

    it('does not let a forged or foreign terms cookie stand in for acceptance', async () => {
      const foreign = await new JwtService({ secret: JWT_SECRET }).signAsync({
        terms: TERMS_VERSION,
      });

      for (const cookie of [
        'melofuse_terms=not-a-token',
        `melofuse_terms=${foreign}`,
        `melofuse_terms=${TERMS_VERSION}`,
      ]) {
        await call('get', '/api/probe', cookie).expect(403);
      }
    });

    it('does not let an anonymous acceptance stand in for a signed-in account', async () => {
      const accept = await call('post', '/api/terms/accept')
        .send({ version: TERMS_VERSION })
        .expect(201);
      const anonymous = setCookies(accept)[0].split(';')[0];
      await call('get', '/api/probe', anonymous).expect(200);

      await call(
        'get',
        '/api/probe',
        `${await sessionCookie('stale')}; ${anonymous}`,
      ).expect(403);
    });

    it('does not accept a terms cookie as a session', async () => {
      const accept = await call('post', '/api/terms/accept')
        .send({ version: TERMS_VERSION })
        .expect(201);
      const token = setCookies(accept)[0].split(';')[0].split('=')[1];

      const me = await call(
        'get',
        '/api/auth/me',
        `melofuse_session=${token}`,
      ).expect(200);

      expect(me.body).toMatchObject({ user: null });
    });

    it('keeps the access tier ahead of the agreement', async () => {
      await app.close();
      app = await createApp(
        world,
        new SpotifyAccessPolicy(false, new Set(['spotify-accepted'])),
      );

      const response = await call(
        'get',
        '/api/probe',
        await sessionCookie('outsider'),
      ).expect(403);

      expect(response.body).toMatchObject({
        code: 'SPOTIFY_ACCESS_RESTRICTED',
      });
    });

    it('keeps sign-out, deletion, stats reset and the session read reachable without acceptance', async () => {
      const cookie = await sessionCookie('stale');

      await call('get', '/api/auth/me', cookie).expect(200);
      await call('post', '/api/auth/logout', cookie).expect(201);
      await call('delete', '/api/stats', cookie).expect(200);
      await call('delete', '/api/account', cookie).expect(200);
      expect(world.rows.has('stale')).toBe(false);
    });
  });

  describe('POST /api/terms/accept', () => {
    it('records the version and time on a signed-in account', async () => {
      const cookie = await sessionCookie('fresh');

      const response = await call('post', '/api/terms/accept', cookie)
        .send({ version: TERMS_VERSION })
        .expect(201);

      expect(response.body).toEqual({ version: TERMS_VERSION, accepted: true });
      expect(world.rows.get('fresh')).toEqual({
        termsVersion: TERMS_VERSION,
        termsAcceptedAt: expect.any(Date),
      });
      await call('get', '/api/probe', cookie).expect(200);
    });

    it('asks an account on an older version to accept again', async () => {
      const cookie = await sessionCookie('stale');
      const before = await call('get', '/api/auth/me', cookie).expect(200);
      expect(before.body).toMatchObject({
        terms: { version: TERMS_VERSION, accepted: false },
      });

      await call('post', '/api/terms/accept', cookie)
        .send({ version: TERMS_VERSION })
        .expect(201);

      const after = await call('get', '/api/auth/me', cookie).expect(200);
      expect(after.body).toMatchObject({ terms: { accepted: true } });
    });

    it('keeps the original timestamp when the same version is accepted twice', async () => {
      const cookie = await sessionCookie('fresh');

      await call('post', '/api/terms/accept', cookie)
        .send({ version: TERMS_VERSION })
        .expect(201);
      await call('post', '/api/terms/accept', cookie)
        .send({ version: TERMS_VERSION })
        .expect(201);

      expect(world.users.recordTermsAcceptance).toHaveBeenCalledTimes(1);
    });

    it.each([
      ['an older version', { version: '2025-01-01' }],
      ['an unknown version', { version: 'latest' }],
    ])('refuses %s', async (_, body) => {
      const response = await call(
        'post',
        '/api/terms/accept',
        await sessionCookie('fresh'),
      )
        .send(body)
        .expect(409);

      expect(response.body).toMatchObject({
        code: 'TERMS_VERSION_MISMATCH',
        details: { version: TERMS_VERSION },
      });
      expect(world.users.recordTermsAcceptance).not.toHaveBeenCalled();
    });

    it('rejects a malformed body and a cross-site origin', async () => {
      await call('post', '/api/terms/accept').send({}).expect(400);
      await request(app.getHttpServer() as Server)
        .post('/api/terms/accept')
        .set('Origin', 'https://elsewhere.example')
        .send({ version: TERMS_VERSION })
        .expect(403);
    });

    it('holds an anonymous acceptance in an HttpOnly session cookie', async () => {
      const response = await call('post', '/api/terms/accept')
        .send({ version: TERMS_VERSION })
        .expect(201);

      const [cookie] = setCookies(response);
      expect(cookie).toMatch(/^melofuse_terms=/);
      expect(cookie).toContain('HttpOnly');
      expect(cookie).toContain('Secure');
      expect(cookie).not.toMatch(/Max-Age|Expires/);

      const pair = cookie.split(';')[0];
      await call('get', '/api/probe', pair).expect(200);
      const me = await call('get', '/api/auth/me', pair).expect(200);
      expect(me.body).toMatchObject({
        user: null,
        terms: { version: TERMS_VERSION, accepted: true },
      });
      expect(world.users.recordTermsAcceptance).not.toHaveBeenCalled();
    });
  });

  describe('sign-in', () => {
    async function pendingAcceptance(): Promise<string> {
      const response = await call('post', '/api/terms/accept')
        .send({ version: TERMS_VERSION })
        .expect(201);
      return setCookies(response)[0].split(';')[0];
    }

    it('stores an acceptance given before sign-in on the account and drops the cookie', async () => {
      const response = await call(
        'get',
        `/api/auth/spotify/callback?code=${CODE}&state=s1`,
        `oauth_state=s1; ${await pendingAcceptance()}`,
      ).expect(302);

      expect(world.rows.get('fresh')).toMatchObject({
        termsVersion: TERMS_VERSION,
      });
      expect(
        setCookies(response).some((cookie) =>
          cookie.startsWith('melofuse_terms=;'),
        ),
      ).toBe(true);
    });

    it('signs in without recording anything when nothing was accepted', async () => {
      const response = await call(
        'get',
        `/api/auth/spotify/callback?code=${CODE}&state=s1`,
        'oauth_state=s1',
      ).expect(302);

      expect(world.users.recordTermsAcceptance).not.toHaveBeenCalled();
      expect(
        setCookies(response).some((cookie) =>
          cookie.startsWith('melofuse_session='),
        ),
      ).toBe(true);
    });
  });
});
