import { Logger } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { AxiosError, AxiosHeaders, type AxiosResponse } from 'axios';
import { SpotifyProviderError } from '@/domain/errors/spotify-provider.error';
import { SpotifyReauthRequiredError } from '@/domain/errors/spotify-reauth-required.error';
import { CredentialsUnreadableError } from '@/domain/errors/credentials-unreadable.error';
import { createOutboundHttp } from '@/infrastructure/http/outbound-http.logging';
import { InMemorySpotifyCredentialRepository } from '@/infrastructure/persistence/in-memory-spotify-credential.repository.testing';
import { SpotifyTokenService } from './spotify-token.service';

jest.mock('@/infrastructure/http/outbound-http.logging', () => ({
  createOutboundHttp: jest.fn(),
}));

const DAY_MS = 86_400_000;

function httpError(
  status: number,
  data: unknown,
  headers: Record<string, string> = {},
): AxiosError {
  return new AxiosError('Request failed', 'ERR_BAD_REQUEST', undefined, {}, {
    status,
    statusText: 'error',
    headers: AxiosHeaders.from(headers),
    data,
  } as AxiosResponse);
}

const invalidGrant = () => httpError(400, { error: 'invalid_grant' });

function tokenReply(overrides: Record<string, unknown> = {}) {
  return {
    data: {
      access_token: 'access-2',
      refresh_token: 'refresh-2',
      expires_in: 3600,
      ...overrides,
    },
  };
}

function setup(reply: () => Promise<unknown>) {
  const post = jest.fn(reply);
  jest.mocked(createOutboundHttp).mockReturnValue({
    post,
  } as unknown as ReturnType<typeof createOutboundHttp>);
  const credentials = new InMemorySpotifyCredentialRepository();
  const config = new ConfigService({
    SPOTIFY_CLIENT_ID: 'client-1',
    SPOTIFY_CLIENT_SECRET: 'secret',
  });
  return {
    credentials,
    post,
    service: () => new SpotifyTokenService(credentials, config),
  };
}

function deferred<T>() {
  let resolve!: (value: T) => void;
  let reject!: (reason: unknown) => void;
  const promise = new Promise<T>((res, rej) => {
    resolve = res;
    reject = rej;
  });
  return { promise, resolve, reject };
}

describe('SpotifyTokenService', () => {
  beforeEach(() => {
    jest.spyOn(Logger.prototype, 'warn').mockImplementation();
    jest.spyOn(Logger.prototype, 'error').mockImplementation();
  });

  afterEach(() => jest.restoreAllMocks());

  describe('access token lifecycle', () => {
    it('returns a fresh access token without calling Spotify', async () => {
      const { credentials, post, service } = setup(() =>
        Promise.reject(new Error('network')),
      );
      credentials.connect('user-1', {
        tokenExpiresAt: new Date(Date.now() + 3_600_000),
      });

      await expect(service().getValidAccessToken('user-1')).resolves.toBe(
        'access-1',
      );
      expect(post).not.toHaveBeenCalled();
    });

    it('stores a rotated refresh token with the new access token', async () => {
      const { credentials, service } = setup(() =>
        Promise.resolve(tokenReply()),
      );
      credentials.connect('user-1');

      await expect(service().getValidAccessToken('user-1')).resolves.toBe(
        'access-2',
      );

      expect(credentials.rows.get('user-1')).toMatchObject({
        accessToken: 'access-2',
        refreshToken: 'refresh-2',
        refreshStartedAt: null,
      });
      expect(credentials.rows.get('user-1')?.checkedAt).toBeInstanceOf(Date);
    });

    it('keeps the current refresh token when the response has none', async () => {
      const { credentials, service } = setup(() =>
        Promise.resolve(tokenReply({ refresh_token: undefined })),
      );
      credentials.connect('user-1');

      await service().getValidAccessToken('user-1');

      expect(credentials.rows.get('user-1')).toMatchObject({
        accessToken: 'access-2',
        refreshToken: 'refresh-1',
      });
    });

    it.each([
      ['an unknown account', undefined],
      [
        'an account without credentials',
        { accessToken: null, refreshToken: null },
      ],
    ])('requires reauthorization for %s', async (_label, row) => {
      const { credentials, post, service } = setup(() =>
        Promise.reject(new Error('network')),
      );
      if (row) {
        credentials.connect('user-1', row);
      }

      await expect(
        service().getValidAccessToken('user-1'),
      ).rejects.toBeInstanceOf(SpotifyReauthRequiredError);
      expect(post).not.toHaveBeenCalled();
    });

    it('treats unreadable stored credentials as a reconnect, never as a revocation', async () => {
      const { credentials, service } = setup(() =>
        Promise.reject(new Error('network')),
      );
      credentials.connect('user-1');
      jest
        .spyOn(credentials, 'find')
        .mockRejectedValue(new CredentialsUnreadableError());

      await expect(
        service().getValidAccessToken('user-1'),
      ).rejects.toBeInstanceOf(SpotifyReauthRequiredError);
      expect(credentials.rows.get('user-1')).toMatchObject({
        refreshToken: 'refresh-1',
      });
    });

    it('keeps credentials it cannot decrypt during the periodic check and never contacts Spotify', async () => {
      const { credentials, post, service } = setup(() =>
        Promise.reject(new Error('network')),
      );
      credentials.connect('user-1');
      jest
        .spyOn(credentials, 'find')
        .mockRejectedValue(new CredentialsUnreadableError());

      await expect(service().validate('user-1', new Date())).resolves.toEqual({
        status: 'rejected',
      });

      expect(post).not.toHaveBeenCalled();
      expect(credentials.rows.get('user-1')).toMatchObject({
        refreshToken: 'refresh-1',
        rejectedAt: null,
      });
    });
  });

  describe('concurrent refreshes', () => {
    it('shares one Spotify call between parallel requests in a process', async () => {
      const { credentials, post, service } = setup(() =>
        Promise.resolve(tokenReply()),
      );
      credentials.connect('user-1');
      const tokens = service();

      const results = await Promise.all(
        Array.from({ length: 6 }, () => tokens.getValidAccessToken('user-1')),
      );

      expect(results).toEqual(Array(6).fill('access-2'));
      expect(post).toHaveBeenCalledTimes(1);
    });

    it('lets one instance refresh while the other waits for the result', async () => {
      const reply = deferred<unknown>();
      const { credentials, post, service } = setup(() => reply.promise);
      credentials.connect('user-1');
      const first = service();
      const second = service();

      const winner = first.getValidAccessToken('user-1');
      await new Promise((resolve) => setTimeout(resolve, 20));
      const loser = second.getValidAccessToken('user-1');
      await new Promise((resolve) => setTimeout(resolve, 20));
      reply.resolve(tokenReply());

      await expect(Promise.all([winner, loser])).resolves.toEqual([
        'access-2',
        'access-2',
      ]);
      expect(post).toHaveBeenCalledTimes(1);
    });

    it('does not restore credentials for an account disconnected during the refresh', async () => {
      const reply = deferred<unknown>();
      const { credentials, service } = setup(() => reply.promise);
      credentials.connect('user-1');

      const pending = service().getValidAccessToken('user-1');
      await new Promise((resolve) => setTimeout(resolve, 20));
      credentials.rows.delete('user-1');
      reply.resolve(tokenReply());

      await expect(pending).rejects.toBeInstanceOf(SpotifyReauthRequiredError);
      expect(credentials.rows.has('user-1')).toBe(false);
    });

    it('keeps the newer credentials of a reconnect that happened during the refresh', async () => {
      const reply = deferred<unknown>();
      const { credentials, service } = setup(() => reply.promise);
      credentials.connect('user-1');

      const pending = service().getValidAccessToken('user-1');
      await new Promise((resolve) => setTimeout(resolve, 20));
      Object.assign(credentials.rows.get('user-1')!, {
        accessToken: 'access-login',
        refreshToken: 'refresh-login',
        tokenExpiresAt: new Date(Date.now() + 3_600_000),
      });
      reply.resolve(tokenReply());

      await expect(pending).resolves.toBe('access-login');
      expect(credentials.rows.get('user-1')?.refreshToken).toBe(
        'refresh-login',
      );
    });

    it('does not read a rejection as revocation when a reconnect won the race', async () => {
      const reply = deferred<unknown>();
      const { credentials, service } = setup(() => reply.promise);
      credentials.connect('user-1');

      const pending = service().getValidAccessToken('user-1');
      await new Promise((resolve) => setTimeout(resolve, 20));
      Object.assign(credentials.rows.get('user-1')!, {
        accessToken: 'access-login',
        refreshToken: 'refresh-login',
      });
      reply.reject(invalidGrant());

      await expect(pending).resolves.toBe('access-login');
      expect(credentials.rows.get('user-1')).toMatchObject({
        refreshToken: 'refresh-login',
      });
    });

    it('retries a failed write of the rotated token and then stops trusting the lost one', async () => {
      const { credentials, post, service } = setup(() =>
        Promise.resolve(tokenReply()),
      );
      credentials.connect('user-1');
      credentials.failRotations = 3;

      await expect(service().getValidAccessToken('user-1')).rejects.toThrow(
        'database unavailable',
      );

      expect(post).toHaveBeenCalledTimes(1);
      const row = credentials.rows.get('user-1')!;
      expect(row.refreshStartedAt).not.toBeNull();

      row.refreshStartedAt = new Date(Date.now() - 60_000);
      post.mockRejectedValueOnce(invalidGrant());
      await expect(
        service().getValidAccessToken('user-1'),
      ).rejects.toBeInstanceOf(SpotifyReauthRequiredError);
      expect(credentials.rows.get('user-1')).toMatchObject({
        refreshToken: null,
      });
    });

    it('succeeds when a write fails once and then recovers', async () => {
      const { credentials, service } = setup(() =>
        Promise.resolve(tokenReply()),
      );
      credentials.connect('user-1');
      credentials.failRotations = 1;

      await expect(service().getValidAccessToken('user-1')).resolves.toBe(
        'access-2',
      );
    });
  });

  describe('rejected refresh tokens', () => {
    it.each([
      ['recent', {}],
      [
        'past the assumed expiry',
        { authorizedAt: new Date(Date.now() - 200 * DAY_MS) },
      ],
      ['of unknown age', { authorizedAt: null }],
      ['issued to another Spotify app', { authorizedClientId: 'other-client' }],
      ['after an interrupted refresh', { refreshStartedAt: new Date(0) }],
    ])(
      'removes the tokens and asks to reconnect, keeping the account, for a grant %s',
      async (_label, overrides) => {
        const { credentials, service } = setup(() =>
          Promise.reject(invalidGrant()),
        );
        credentials.connect('user-1', overrides);

        await expect(
          service().getValidAccessToken('user-1'),
        ).rejects.toBeInstanceOf(SpotifyReauthRequiredError);

        const row = credentials.rows.get('user-1')!;
        expect(row).toMatchObject({ accessToken: null, refreshToken: null });
        expect(row.rejectedAt).toBeInstanceOf(Date);
      },
    );

    it('treats several rejections together as plain reauthorizations', async () => {
      const { credentials, service } = setup(() =>
        Promise.reject(invalidGrant()),
      );
      credentials.connect('user-1');
      credentials.connect('user-2');

      await service()
        .getValidAccessToken('user-1')
        .catch(() => undefined);
      await service()
        .getValidAccessToken('user-2')
        .catch(() => undefined);

      for (const id of ['user-1', 'user-2']) {
        expect(credentials.rows.get(id)).toMatchObject({
          refreshToken: null,
        });
      }
    });
  });

  describe('failures that are not a rejection', () => {
    it.each([
      ['a Spotify outage', httpError(503, { error: 'server_error' }), true],
      ['a rate limit', httpError(429, {}), false],
      [
        'an invalid application client',
        httpError(401, { error: 'invalid_client' }),
        false,
      ],
      [
        'a malformed token request',
        httpError(400, { error: 'invalid_request' }),
        false,
      ],
      [
        'a timeout',
        new AxiosError('timeout of 10000ms exceeded', 'ECONNABORTED'),
        true,
      ],
      [
        'a network failure',
        new AxiosError('socket hang up', 'ECONNRESET'),
        true,
      ],
      [
        'a request that never left',
        new AxiosError('getaddrinfo ENOTFOUND', 'ENOTFOUND'),
        false,
      ],
    ])(
      'keeps the credentials after %s',
      async (_label, failure, outcomeUnknown) => {
        const { credentials, service } = setup(() => Promise.reject(failure));
        credentials.connect('user-1');

        const error: unknown = await service()
          .getValidAccessToken('user-1')
          .catch((caught: unknown) => caught);

        expect(error).toBe(failure);
        expect(error).not.toBeInstanceOf(SpotifyReauthRequiredError);
        const row = credentials.rows.get('user-1')!;
        expect(row).toMatchObject({
          accessToken: 'access-1',
          refreshToken: 'refresh-1',
          rejectedAt: null,
        });
        expect(row.refreshStartedAt !== null).toBe(outcomeUnknown);
      },
    );

    it('logs the failure category without ids, tokens or provider text', async () => {
      const { credentials, service } = setup(() =>
        Promise.reject(
          httpError(400, {
            error: 'invalid_grant',
            error_description: 'Refresh token revoked for someone@example.com',
          }),
        ),
      );
      credentials.connect('user-1', { refreshToken: 'SYNTHETIC_REFRESH' });
      const lines: string[] = [];
      jest
        .spyOn(Logger.prototype, 'warn')
        .mockImplementation((line) => void lines.push(String(line)));

      await service()
        .getValidAccessToken('user-1')
        .catch(() => undefined);

      expect(lines.map((line) => JSON.parse(line) as unknown)).toEqual([
        { event: 'spotify.authorization.rejected', cause: 'unexplained' },
      ]);
    });

    it('fails with an unavailable error when another instance holds the refresh too long', async () => {
      jest.useFakeTimers();
      try {
        const { credentials, service } = setup(() =>
          Promise.reject(new Error('network')),
        );
        credentials.connect('user-1', { refreshStartedAt: new Date() });

        const pending = service()
          .getValidAccessToken('user-1')
          .catch((caught: unknown) => caught);
        await jest.advanceTimersByTimeAsync(10_000);

        await expect(pending).resolves.toBeInstanceOf(SpotifyProviderError);
      } finally {
        jest.useRealTimers();
      }
    });
  });

  describe('validate', () => {
    const checkedBefore = () => new Date(Date.now() - DAY_MS);

    it('refreshes even when the access token is still fresh', async () => {
      const { credentials, post, service } = setup(() =>
        Promise.resolve(tokenReply()),
      );
      credentials.connect('user-1', {
        tokenExpiresAt: new Date(Date.now() + 3_600_000),
      });

      await expect(
        service().validate('user-1', checkedBefore()),
      ).resolves.toEqual({ status: 'valid' });
      expect(post).toHaveBeenCalledTimes(1);
    });

    it('skips an account that another run or a recent request already checked', async () => {
      const { credentials, post, service } = setup(() =>
        Promise.reject(new Error('network')),
      );
      credentials.connect('user-1', { checkedAt: new Date() });

      await expect(
        service().validate('user-1', checkedBefore()),
      ).resolves.toEqual({ status: 'skipped' });
      expect(post).not.toHaveBeenCalled();
    });

    it('reports a rejection and a rate limit distinctly', async () => {
      const rejected = setup(() => Promise.reject(invalidGrant()));
      rejected.credentials.connect('user-1');
      await expect(
        rejected.service().validate('user-1', checkedBefore()),
      ).resolves.toEqual({ status: 'rejected' });

      const limited = setup(() =>
        Promise.reject(httpError(429, {}, { 'retry-after': '120' })),
      );
      limited.credentials.connect('user-1');
      await expect(
        limited.service().validate('user-1', checkedBefore()),
      ).resolves.toEqual({ status: 'rate_limited', retryAfterSeconds: 120 });
    });

    it('reports an outage as unavailable without touching the account', async () => {
      const { credentials, service } = setup(() =>
        Promise.reject(httpError(503, {})),
      );
      credentials.connect('user-1');

      await expect(
        service().validate('user-1', checkedBefore()),
      ).resolves.toEqual({ status: 'unavailable' });
      expect(credentials.rows.get('user-1')?.refreshToken).toBe('refresh-1');
    });
  });
});

describe('SpotifyTokenService isolation between users', () => {
  afterEach(() => jest.restoreAllMocks());

  it('refreshes each user separately when their calls overlap', async () => {
    let issued = 0;
    const { credentials, post, service } = setup(() => {
      issued += 1;
      return Promise.resolve(
        tokenReply({ access_token: `access-for-${issued}` }),
      );
    });
    credentials.connect('user-1');
    credentials.connect('user-2');
    const tokens = service();

    const [first, second] = await Promise.all([
      tokens.getValidAccessToken('user-1'),
      tokens.getValidAccessToken('user-2'),
    ]);

    expect(post).toHaveBeenCalledTimes(2);
    expect(first).not.toBe(second);
    expect(credentials.rows.get('user-1')?.accessToken).toBe(first);
    expect(credentials.rows.get('user-2')?.accessToken).toBe(second);
  });
});
