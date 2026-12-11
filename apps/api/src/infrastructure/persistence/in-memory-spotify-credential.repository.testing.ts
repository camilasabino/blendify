import type {
  SpotifyCredentialRepositoryPort,
  SpotifyTokens,
  StoredSpotifyCredentials,
} from '@/domain/repositories/spotify-credential.repository.port';

export interface CredentialRow {
  spotifyId: string;
  accessToken: string | null;
  refreshToken: string | null;
  tokenExpiresAt: Date;
  authorizedAt: Date | null;
  authorizedClientId: string | null;
  checkedAt: Date | null;
  rejectedAt: Date | null;
  refreshStartedAt: Date | null;
}

const sameTime = (a: Date | null, b: Date | null) =>
  (a?.getTime() ?? null) === (b?.getTime() ?? null);

export class InMemorySpotifyCredentialRepository implements SpotifyCredentialRepositoryPort {
  readonly rows = new Map<string, CredentialRow>();
  failRotations = 0;

  connect(
    userId: string,
    overrides: Partial<CredentialRow> = {},
  ): CredentialRow {
    const row: CredentialRow = {
      spotifyId: `spotify-${userId}`,
      accessToken: 'access-1',
      refreshToken: 'refresh-1',
      tokenExpiresAt: new Date(0),
      authorizedAt: new Date(Date.now() - 10 * 86_400_000),
      authorizedClientId: 'client-1',
      checkedAt: null,
      rejectedAt: null,
      refreshStartedAt: null,
      ...overrides,
    };
    this.rows.set(userId, row);
    return row;
  }

  find(userId: string): Promise<StoredSpotifyCredentials | null> {
    const row = this.rows.get(userId);
    if (!row?.accessToken || !row.refreshToken) {
      return Promise.resolve(null);
    }
    return Promise.resolve({
      accessToken: row.accessToken,
      refreshToken: row.refreshToken,
      revision: row.refreshToken,
      tokenExpiresAt: row.tokenExpiresAt,
      authorizedAt: row.authorizedAt,
      authorizedClientId: row.authorizedClientId,
      checkedAt: row.checkedAt,
      refreshStartedAt: row.refreshStartedAt,
    });
  }

  claimRefresh(
    userId: string,
    previousStartedAt: Date | null,
    startedAt: Date,
  ): Promise<boolean> {
    const row = this.rows.get(userId);
    if (!row || !sameTime(row.refreshStartedAt, previousStartedAt)) {
      return Promise.resolve(false);
    }
    row.refreshStartedAt = startedAt;
    return Promise.resolve(true);
  }

  releaseRefresh(
    userId: string,
    startedAt: Date,
    restoreTo: Date | null,
  ): Promise<void> {
    const row = this.rows.get(userId);
    if (row && sameTime(row.refreshStartedAt, startedAt)) {
      row.refreshStartedAt = restoreTo;
    }
    return Promise.resolve();
  }

  rotate(
    userId: string,
    revision: string,
    tokens: SpotifyTokens,
    checkedAt: Date,
  ): Promise<boolean> {
    if (this.failRotations > 0) {
      this.failRotations -= 1;
      return Promise.reject(new Error('database unavailable'));
    }
    const row = this.rows.get(userId);
    if (row?.refreshToken !== revision) {
      return Promise.resolve(false);
    }
    Object.assign(row, {
      accessToken: tokens.accessToken,
      refreshToken: tokens.refreshToken,
      tokenExpiresAt: tokens.tokenExpiresAt,
      checkedAt,
      refreshStartedAt: null,
    });
    return Promise.resolve(true);
  }

  discard(
    userId: string,
    revision: string,
    rejectedAt: Date,
  ): Promise<boolean> {
    const row = this.rows.get(userId);
    if (row?.refreshToken !== revision) {
      return Promise.resolve(false);
    }
    Object.assign(row, {
      accessToken: null,
      refreshToken: null,
      authorizedAt: null,
      authorizedClientId: null,
      refreshStartedAt: null,
      rejectedAt,
    });
    return Promise.resolve(true);
  }

  listDueForValidation(checkedBefore: Date, limit: number): Promise<string[]> {
    return Promise.resolve(
      [...this.rows]
        .filter(
          ([, row]) =>
            row.refreshToken !== null &&
            (row.checkedAt === null || row.checkedAt < checkedBefore),
        )
        .map(([id]) => id)
        .slice(0, limit),
    );
  }

  reencryptOutdated(): Promise<{ reencrypted: number; unreadable: number }> {
    return Promise.resolve({ reencrypted: 0, unreadable: 0 });
  }
}
