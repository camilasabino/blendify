import { Inject, Injectable, Logger } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import axios, { AxiosInstance } from 'axios';
import { explainRefreshRejection } from '@/domain/auth/spotify-authorization';
import { CredentialsUnreadableError } from '@/domain/errors/credentials-unreadable.error';
import { SpotifyProviderError } from '@/domain/errors/spotify-provider.error';
import { SpotifyReauthRequiredError } from '@/domain/errors/spotify-reauth-required.error';
import type {
  AuthorizationCheck,
  SpotifyAuthorizationValidatorPort,
} from '@/domain/repositories/spotify-authorization.validator.port';
import {
  SPOTIFY_CREDENTIAL_REPOSITORY,
  type SpotifyCredentialRepositoryPort,
  type SpotifyTokens,
  type StoredSpotifyCredentials,
} from '@/domain/repositories/spotify-credential.repository.port';
import { createOutboundHttp } from '@/infrastructure/http/outbound-http.logging';
import { SPOTIFY_HTTP_TIMEOUT_MS } from '@/infrastructure/spotify/spotify.constants';
import { isSpotifyQuotaBlocked } from '@/infrastructure/spotify/spotify-rate-limit';

const ACCESS_TOKEN_SKEW_MS = 60_000;
const REFRESH_LEASE_MS = 2 * SPOTIFY_HTTP_TIMEOUT_MS;
const LEASE_POLL_MS = 250;
const LEASE_POLL_ATTEMPTS = 20;
const PERSIST_ATTEMPTS = 3;
const PERSIST_RETRY_DELAY_MS = 200;
const REQUEST_NOT_SENT_CODES = new Set([
  'ECONNREFUSED',
  'ENOTFOUND',
  'EAI_AGAIN',
]);
// A stale, non-null lease records that an earlier refresh may have rotated the token.
const OUTCOME_UNKNOWN_LEASE = new Date(0);

interface TokenResponse {
  access_token: string;
  refresh_token?: string;
  expires_in: number;
}

@Injectable()
export class SpotifyTokenService implements SpotifyAuthorizationValidatorPort {
  private readonly logger = new Logger(SpotifyTokenService.name);
  private readonly accountsApi: AxiosInstance;
  private readonly inFlight = new Map<string, Promise<string>>();

  constructor(
    @Inject(SPOTIFY_CREDENTIAL_REPOSITORY)
    private readonly credentials: SpotifyCredentialRepositoryPort,
    private readonly config: ConfigService,
  ) {
    this.accountsApi = createOutboundHttp({
      baseURL: 'https://accounts.spotify.com',
      timeout: SPOTIFY_HTTP_TIMEOUT_MS,
    });
  }

  async getValidAccessToken(userId: string): Promise<string> {
    const stored = await this.read(userId);
    return isFresh(stored)
      ? stored.accessToken
      : this.refreshOnce(userId, false);
  }

  async validate(
    userId: string,
    checkedBefore: Date,
  ): Promise<AuthorizationCheck> {
    if (isSpotifyQuotaBlocked()) {
      return { status: 'rate_limited', retryAfterSeconds: null };
    }
    try {
      const stored = await this.read(userId);
      if (stored.checkedAt && stored.checkedAt >= checkedBefore) {
        return { status: 'skipped' };
      }
      await this.refreshOnce(userId, true);
      return { status: 'valid' };
    } catch (error) {
      if (error instanceof SpotifyReauthRequiredError) {
        return { status: 'rejected' };
      }
      if (axios.isAxiosError(error) && error.response?.status === 429) {
        const retryAfter = Number(error.response.headers['retry-after']);
        return {
          status: 'rate_limited',
          retryAfterSeconds: retryAfter > 0 ? retryAfter : null,
        };
      }
      return { status: 'unavailable' };
    }
  }

  private refreshOnce(userId: string, force: boolean): Promise<string> {
    let flight = this.inFlight.get(userId);
    if (!flight) {
      flight = this.refresh(userId, force).finally(() => {
        this.inFlight.delete(userId);
      });
      this.inFlight.set(userId, flight);
    }
    return flight;
  }

  private async refresh(userId: string, force: boolean): Promise<string> {
    let mustExchange = force;
    for (let attempt = 0; attempt < LEASE_POLL_ATTEMPTS; attempt += 1) {
      const stored = await this.read(userId);
      if (!mustExchange && isFresh(stored)) {
        return stored.accessToken;
      }

      const startedAt = new Date();
      if (isLeaseHeld(stored, startedAt)) {
        mustExchange = false;
        await sleep(LEASE_POLL_MS);
        continue;
      }
      if (
        await this.credentials.claimRefresh(
          userId,
          stored.refreshStartedAt,
          startedAt,
        )
      ) {
        return this.exchange(userId, stored, startedAt);
      }
    }
    throw new SpotifyProviderError('SPOTIFY_UNAVAILABLE', {
      operation: 'refreshAccessToken',
      category: 'timeout',
      status: null,
    });
  }

  private async exchange(
    userId: string,
    stored: StoredSpotifyCredentials,
    startedAt: Date,
  ): Promise<string> {
    let data: TokenResponse;
    try {
      data = await this.requestToken(stored.refreshToken);
    } catch (error) {
      if (isInvalidGrant(error)) {
        return this.reject(userId, stored);
      }
      await this.abandon(userId, stored, startedAt, error);
      throw error;
    }

    const rotated = await this.persist(userId, stored.revision, {
      accessToken: data.access_token,
      refreshToken: data.refresh_token ?? stored.refreshToken,
      tokenExpiresAt: new Date(Date.now() + data.expires_in * 1000),
    });
    return rotated ? data.access_token : (await this.read(userId)).accessToken;
  }

  private async requestToken(refreshToken: string): Promise<TokenResponse> {
    const clientId = this.config.getOrThrow<string>('SPOTIFY_CLIENT_ID');
    const clientSecret = this.config.getOrThrow<string>(
      'SPOTIFY_CLIENT_SECRET',
    );
    const basicAuth = Buffer.from(`${clientId}:${clientSecret}`).toString(
      'base64',
    );
    const { data } = await this.accountsApi.post<TokenResponse>(
      '/api/token',
      new URLSearchParams({
        grant_type: 'refresh_token',
        refresh_token: refreshToken,
      }).toString(),
      {
        headers: {
          'Content-Type': 'application/x-www-form-urlencoded',
          Authorization: `Basic ${basicAuth}`,
        },
      },
    );
    return data;
  }

  private async persist(
    userId: string,
    revision: string,
    tokens: SpotifyTokens,
  ): Promise<boolean> {
    for (let attempt = 1; ; attempt += 1) {
      try {
        return await this.credentials.rotate(
          userId,
          revision,
          tokens,
          new Date(),
        );
      } catch (error) {
        if (attempt >= PERSIST_ATTEMPTS) {
          this.log('error', 'spotify.token.not_persisted');
          throw error;
        }
        await sleep(PERSIST_RETRY_DELAY_MS * attempt);
      }
    }
  }

  private async abandon(
    userId: string,
    stored: StoredSpotifyCredentials,
    startedAt: Date,
    error: unknown,
  ): Promise<void> {
    const status = axios.isAxiosError(error)
      ? (error.response?.status ?? null)
      : null;
    const errorCode = oauthErrorCode(error);
    this.log(
      errorCode === 'invalid_client' ? 'error' : 'warn',
      errorCode === 'invalid_client'
        ? 'spotify.token.invalid_client'
        : 'spotify.token.refresh_failed',
      { status },
    );
    await this.credentials
      .releaseRefresh(
        userId,
        startedAt,
        mayHaveRotated(error) ? OUTCOME_UNKNOWN_LEASE : stored.refreshStartedAt,
      )
      .catch(() => this.log('warn', 'spotify.token.lease_not_released'));
  }

  private async reject(
    userId: string,
    stored: StoredSpotifyCredentials,
  ): Promise<string> {
    const current = await this.read(userId);
    if (current.revision !== stored.revision) {
      return current.accessToken;
    }

    const now = new Date();
    const cause = explainRefreshRejection({
      authorizedAt: stored.authorizedAt,
      issuedToCurrentClient:
        stored.authorizedClientId ===
        this.config.getOrThrow<string>('SPOTIFY_CLIENT_ID'),
      earlierRefreshOutcomeUnknown: stored.refreshStartedAt !== null,
      now,
    });
    const discarded = await this.credentials.discard(
      userId,
      stored.revision,
      now,
    );
    if (!discarded) {
      return (await this.read(userId)).accessToken;
    }

    this.log('warn', 'spotify.authorization.rejected', { cause });
    throw new SpotifyReauthRequiredError();
  }

  private async read(userId: string): Promise<StoredSpotifyCredentials> {
    try {
      const stored = await this.credentials.find(userId);
      if (!stored) {
        throw new SpotifyReauthRequiredError();
      }
      return stored;
    } catch (error) {
      if (error instanceof CredentialsUnreadableError) {
        this.log('error', 'spotify.credentials.unreadable');
        throw new SpotifyReauthRequiredError();
      }
      throw error;
    }
  }

  private log(
    level: 'warn' | 'error',
    event: string,
    fields: Record<string, unknown> = {},
  ): void {
    this.logger[level](JSON.stringify({ event, ...fields }));
  }
}

function isFresh(stored: StoredSpotifyCredentials): boolean {
  return stored.tokenExpiresAt.getTime() - ACCESS_TOKEN_SKEW_MS > Date.now();
}

function isLeaseHeld(stored: StoredSpotifyCredentials, now: Date): boolean {
  return (
    stored.refreshStartedAt !== null &&
    now.getTime() - stored.refreshStartedAt.getTime() < REFRESH_LEASE_MS
  );
}

function oauthErrorCode(error: unknown): unknown {
  if (!axios.isAxiosError(error)) {
    return undefined;
  }
  const data: unknown = error.response?.data;
  return typeof data === 'object' && data !== null
    ? (data as { error?: unknown }).error
    : undefined;
}

function isInvalidGrant(error: unknown): boolean {
  return (
    axios.isAxiosError(error) &&
    error.response?.status === 400 &&
    oauthErrorCode(error) === 'invalid_grant'
  );
}

function mayHaveRotated(error: unknown): boolean {
  if (!axios.isAxiosError(error)) {
    return true;
  }
  const status = error.response?.status;
  return status === undefined
    ? !REQUEST_NOT_SENT_CODES.has(error.code ?? '')
    : status >= 500;
}

function sleep(ms: number): Promise<void> {
  return new Promise((resolve) => setTimeout(resolve, ms));
}
