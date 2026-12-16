import { TERMS_VERSION } from '@melofuse/contracts';
import { Logger, type INestApplication } from '@nestjs/common';
import { ConfigModule } from '@nestjs/config';
import { APP_GUARD } from '@nestjs/core';
import { JwtModule } from '@nestjs/jwt';
import { PassportModule } from '@nestjs/passport';
import { Test } from '@nestjs/testing';
import cookieParser from 'cookie-parser';
import type { Server } from 'http';
import request from 'supertest';
import { USER_REPOSITORY } from '@/domain/repositories/user.repository.port';
import { User } from '@/domain/user/user.entity';
import { SpotifyAccessPolicy } from '@/domain/access/spotify-access.policy';
import { AuthService } from '@/infrastructure/auth/auth.service';
import { JwtStrategy } from '@/infrastructure/auth/jwt.strategy';
import { SpotifyAuthClient } from '@/infrastructure/spotify/spotify-auth.client';
import { SpotifyAccountRestrictedError } from '@/infrastructure/spotify/spotify-auth.errors';
import { GlobalExceptionFilter } from '@/presentation/filters/global-exception.filter';
import { OriginCsrfGuard } from '@/presentation/guards/origin-csrf.guard';
import { createBodyParser } from '@/presentation/http/body-limits';
import { inMemoryRequestLimitProviders } from '@/presentation/request-limits/request-limits.testing';
import { termsAcceptanceProviders } from '@/presentation/terms-acceptance.testing';
import { DEFAULT_RATE_LIMITS } from '@/presentation/request-limits/request-limits.config';
import { AuthController } from './auth.controller';
import { TermsController } from './terms.controller';
import { listenOnLoopback } from '@/presentation/http/loopback.testing';

const FRONTEND = 'http://localhost:5173';
const JWT_SECRET = 'spotify-auth-callback-test-secret';
const STATE = 'state-token';
const CODE = 'authorization-code';

function spotifyAuthDouble() {
  return {
    getAuthorizationUrl: jest.fn(
      () => 'https://accounts.spotify.com/authorize',
    ),
    exchangeCode: jest.fn(() =>
      Promise.resolve({
        accessToken: 'access',
        refreshToken: 'refresh',
        expiresIn: 3600,
      }),
    ),
    getProfile: jest.fn(() =>
      Promise.resolve({
        spotifyId: 'spotify-user',
        displayName: 'Camila',
        imageUrl: undefined,
      }),
    ),
  };
}

function userRepositoryDouble() {
  return {
    findById: jest.fn(() => Promise.resolve(null)),
    findBySpotifyId: jest.fn((): Promise<User | null> => Promise.resolve(null)),
    upsertWithTokens: jest.fn((input: { id: string; spotifyId: string }) =>
      Promise.resolve(
        User.create({
          id: input.id,
          spotifyId: input.spotifyId,
          displayName: 'Camila',
        }),
      ),
    ),
  };
}

async function createApp(world: {
  spotifyAuth: ReturnType<typeof spotifyAuthDouble>;
  users: ReturnType<typeof userRepositoryDouble>;
  access?: SpotifyAccessPolicy;
}): Promise<INestApplication> {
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
    controllers: [AuthController, TermsController],
    providers: [
      AuthService,
      {
        provide: SpotifyAccessPolicy,
        useValue: world.access ?? new SpotifyAccessPolicy(true, new Set()),
      },
      ...termsAcceptanceProviders(),
      ...inMemoryRequestLimitProviders(),
      JwtStrategy,
      { provide: APP_GUARD, useClass: OriginCsrfGuard },
      { provide: SpotifyAuthClient, useValue: world.spotifyAuth },
      { provide: USER_REPOSITORY, useValue: world.users },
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

function setCookies(response: request.Response): string[] {
  const header = response.headers['set-cookie'];
  if (!header) {
    return [];
  }
  return Array.isArray(header) ? header : [header];
}

function sessionCookie(response: request.Response): string | undefined {
  return setCookies(response).find((cookie) =>
    cookie.startsWith('melofuse_session='),
  );
}

function clearsOAuthState(response: request.Response): boolean {
  return setCookies(response).some(
    (cookie) =>
      cookie.startsWith('oauth_state=;') ||
      /^oauth_state=;/.test(cookie) ||
      /^oauth_state=\s*;/.test(cookie),
  );
}

describe('GET /api/auth/spotify/callback', () => {
  let app: INestApplication;
  let spotifyAuth: ReturnType<typeof spotifyAuthDouble>;
  let users: ReturnType<typeof userRepositoryDouble>;

  let termsCookie: string;

  function callback(
    query: Record<string, string>,
    options: { state?: string | null; terms?: boolean } = {},
  ) {
    const stateCookie =
      options.state === null ? null : (options.state ?? STATE);
    const call = request(app.getHttpServer() as Server).get(
      `/api/auth/spotify/callback?${new URLSearchParams(query).toString()}`,
    );
    const cookies = [
      ...(stateCookie === null ? [] : [`oauth_state=${stateCookie}`]),
      ...(options.terms === false ? [] : [termsCookie]),
    ];
    return cookies.length === 0 ? call : call.set('Cookie', cookies);
  }

  beforeEach(async () => {
    spotifyAuth = spotifyAuthDouble();
    users = userRepositoryDouble();
    app = await createApp({ spotifyAuth, users });
    const accepted = await request(app.getHttpServer() as Server)
      .post('/api/terms/accept')
      .set('Origin', FRONTEND)
      .send({ version: TERMS_VERSION })
      .expect(201);
    termsCookie = (
      accepted.headers['set-cookie'] as unknown as string[]
    )[0].split(';')[0];
  });

  afterEach(async () => {
    await app.close();
  });

  it('sends a successful login to the application home', async () => {
    const response = await callback({ code: CODE, state: STATE }).expect(302);

    expect(response.headers.location).toBe(`${FRONTEND}/create`);
    expect(sessionCookie(response)).toBeDefined();
    expect(clearsOAuthState(response)).toBe(true);
    expect(users.upsertWithTokens).toHaveBeenCalledTimes(1);
  });

  it('records when and for which Spotify app the authorization was granted', async () => {
    const before = Date.now();

    await callback({ code: CODE, state: STATE }).expect(302);

    const [saved] = users.upsertWithTokens.mock.calls[0] as unknown as [
      Record<string, unknown>,
    ];
    expect(saved).toMatchObject({
      spotifyId: 'spotify-user',
      accessToken: 'access',
      refreshToken: 'refresh',
      authorizedClientId: 'client-1',
    });
    expect((saved.authorizedAt as Date).getTime()).toBeGreaterThanOrEqual(
      before,
    );
    expect(saved).not.toHaveProperty('email');
  });

  it('never reuses the id of an account that may have been deleted meanwhile', async () => {
    users.findBySpotifyId.mockResolvedValue(
      User.create({
        id: 'existing-id',
        spotifyId: 'spotify-user',
        displayName: 'Camila',
      }),
    );

    await callback({ code: CODE, state: STATE }).expect(302);

    const [saved] = users.upsertWithTokens.mock.calls[0] as unknown as [
      { id: string },
    ];
    expect(saved.id).not.toBe('existing-id');
  });

  it('refuses to create an account for a visitor who has not accepted the terms', async () => {
    const response = await callback(
      { code: CODE, state: STATE },
      { terms: false },
    ).expect(302);

    expect(response.headers.location).toBe(
      `${FRONTEND}/?auth_error=terms_required`,
    );
    expect(sessionCookie(response)).toBeUndefined();
    expect(clearsOAuthState(response)).toBe(true);
    expect(users.upsertWithTokens).not.toHaveBeenCalled();
  });

  it('lets an existing account sign in without accepting, to exercise its rights', async () => {
    users.findBySpotifyId.mockResolvedValue(
      User.create({
        id: 'existing',
        spotifyId: 'spotify-user',
        displayName: 'Camila',
      }),
    );

    const response = await callback(
      { code: CODE, state: STATE },
      { terms: false },
    ).expect(302);

    expect(response.headers.location).toBe(`${FRONTEND}/create`);
    expect(sessionCookie(response)).toBeDefined();
  });

  it('reports a cancelled authorization without touching the session', async () => {
    const response = await callback({
      error: 'access_denied',
      state: STATE,
    }).expect(302);

    expect(response.headers.location).toBe(
      `${FRONTEND}/?auth_error=access_denied`,
    );
    expect(sessionCookie(response)).toBeUndefined();
    expect(clearsOAuthState(response)).toBe(true);
    expect(spotifyAuth.exchangeCode).not.toHaveBeenCalled();
    expect(users.upsertWithTokens).not.toHaveBeenCalled();
  });

  it('keeps any other authorization error generic', async () => {
    const response = await callback({
      error: 'server_error',
      state: STATE,
    }).expect(302);

    expect(response.headers.location).toBe(
      `${FRONTEND}/?auth_error=connection_failed`,
    );
    expect(users.upsertWithTokens).not.toHaveBeenCalled();
  });

  it('reports an account that cannot use Spotify-connected features', async () => {
    spotifyAuth.getProfile.mockRejectedValueOnce(
      new SpotifyAccountRestrictedError(),
    );

    const response = await callback({ code: CODE, state: STATE }).expect(302);

    expect(response.headers.location).toBe(
      `${FRONTEND}/?auth_error=access_restricted`,
    );
    expect(sessionCookie(response)).toBeUndefined();
    expect(clearsOAuthState(response)).toBe(true);
  });

  it('persists no user and no Spotify tokens for a restricted account', async () => {
    spotifyAuth.getProfile.mockRejectedValueOnce(
      new SpotifyAccountRestrictedError(),
    );

    await callback({ code: CODE, state: STATE }).expect(302);

    expect(users.upsertWithTokens).not.toHaveBeenCalled();
  });

  it('keeps surfacing the same outcome on a repeated attempt', async () => {
    spotifyAuth.getProfile.mockRejectedValue(
      new SpotifyAccountRestrictedError(),
    );

    const first = await callback({ code: CODE, state: STATE }).expect(302);
    const second = await callback(
      { code: `${CODE}-2`, state: `${STATE}-2` },
      { state: `${STATE}-2` },
    ).expect(302);

    for (const response of [first, second]) {
      expect(response.headers.location).toBe(
        `${FRONTEND}/?auth_error=access_restricted`,
      );
      expect(sessionCookie(response)).toBeUndefined();
    }
    expect(users.upsertWithTokens).not.toHaveBeenCalled();
  });

  it('maps an unexpected provider failure to a generic connection error', async () => {
    spotifyAuth.getProfile.mockRejectedValueOnce(new Error('socket hang up'));

    const response = await callback({ code: CODE, state: STATE }).expect(302);

    expect(response.headers.location).toBe(
      `${FRONTEND}/?auth_error=connection_failed`,
    );
    expect(sessionCookie(response)).toBeUndefined();
    expect(users.upsertWithTokens).not.toHaveBeenCalled();
  });

  it('maps a failed token exchange to a generic connection error', async () => {
    spotifyAuth.exchangeCode.mockRejectedValueOnce(new Error('invalid_grant'));

    const response = await callback({ code: CODE, state: STATE }).expect(302);

    expect(response.headers.location).toBe(
      `${FRONTEND}/?auth_error=connection_failed`,
    );
    expect(spotifyAuth.getProfile).not.toHaveBeenCalled();
    expect(users.upsertWithTokens).not.toHaveBeenCalled();
  });

  it('logs a failed callback without the code, the state or the provider message', async () => {
    const lines: string[] = [];
    const capture = (...args: unknown[]) => {
      lines.push(args.map((arg) => JSON.stringify(arg) ?? '').join(' '));
    };
    jest.spyOn(Logger.prototype, 'warn').mockImplementation(capture);
    jest.spyOn(Logger.prototype, 'error').mockImplementation(capture);
    spotifyAuth.exchangeCode.mockRejectedValueOnce(
      new Error(`provider echoed ${CODE} and ${STATE} and secret-token`),
    );

    await callback({ code: CODE, state: STATE }).expect(302);

    const logged = lines.join('\n');
    expect(logged).toContain('connection_failed');
    expect(logged).not.toContain(CODE);
    expect(logged).not.toContain(STATE);
    expect(logged).not.toContain('secret-token');
    jest.restoreAllMocks();
  });

  it('rejects a mismatched state without contacting Spotify', async () => {
    const response = await callback(
      { code: CODE, state: STATE },
      { state: 'other-state' },
    ).expect(302);

    expect(response.headers.location).toBe(
      `${FRONTEND}/?auth_error=invalid_state`,
    );
    expect(spotifyAuth.exchangeCode).not.toHaveBeenCalled();
    expect(sessionCookie(response)).toBeUndefined();
    expect(clearsOAuthState(response)).toBe(true);
  });

  it('rejects a callback with no state cookie at all', async () => {
    const response = await callback(
      { code: CODE, state: STATE },
      { state: null },
    ).expect(302);

    expect(response.headers.location).toBe(
      `${FRONTEND}/?auth_error=invalid_state`,
    );
    expect(spotifyAuth.exchangeCode).not.toHaveBeenCalled();
  });

  it('stops calling Spotify once a client exhausts the login limit', async () => {
    const { limit } = DEFAULT_RATE_LIMITS.login;
    for (let attempt = 0; attempt < limit; attempt += 1) {
      await callback({ code: `${CODE}-${attempt}`, state: STATE }).expect(302);
    }

    const response = await callback({ code: CODE, state: STATE }).expect(302);

    expect(response.headers.location).toBe(
      `${FRONTEND}/?auth_error=connection_failed`,
    );
    expect(sessionCookie(response)).toBeUndefined();
    expect(clearsOAuthState(response)).toBe(true);
    expect(spotifyAuth.exchangeCode).toHaveBeenCalledTimes(limit);
  });

  it('does not spend the login limit on a rejected state', async () => {
    for (
      let attempt = 0;
      attempt <= DEFAULT_RATE_LIMITS.login.limit;
      attempt += 1
    ) {
      await callback({ code: CODE, state: STATE }, { state: 'other' });
    }

    const response = await callback({ code: CODE, state: STATE }).expect(302);

    expect(response.headers.location).toBe(`${FRONTEND}/create`);
  });

  describe('when access is restricted', () => {
    async function restrictTo(...spotifyIds: string[]) {
      await app.close();
      app = await createApp({
        spotifyAuth,
        users,
        access: new SpotifyAccessPolicy(false, new Set(spotifyIds)),
      });
    }

    it('persists an allowlisted account', async () => {
      await restrictTo('spotify-user');

      const response = await callback({ code: CODE, state: STATE }).expect(302);

      expect(sessionCookie(response)).toBeDefined();
      expect(users.upsertWithTokens).toHaveBeenCalledTimes(1);
    });

    it('stores nothing and opens no session for a new outsider', async () => {
      await restrictTo('someone-else');

      const response = await callback({ code: CODE, state: STATE }).expect(302);

      expect(response.headers.location).toBe(
        `${FRONTEND}/?auth_error=access_restricted`,
      );
      expect(sessionCookie(response)).toBeUndefined();
      expect(clearsOAuthState(response)).toBe(true);
      expect(users.upsertWithTokens).not.toHaveBeenCalled();
    });

    it('signs an existing outsider in without storing the new tokens', async () => {
      users.findBySpotifyId.mockResolvedValue(
        User.create({
          id: 'existing-id',
          spotifyId: 'spotify-user',
          displayName: 'Listener',
        }),
      );
      await restrictTo('someone-else');

      const response = await callback({ code: CODE, state: STATE }).expect(302);

      expect(response.headers.location).toBe(`${FRONTEND}/create`);
      expect(sessionCookie(response)).toBeDefined();
      expect(users.upsertWithTokens).not.toHaveBeenCalled();
    });
  });
});
