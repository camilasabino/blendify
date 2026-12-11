export const SPOTIFY_CREDENTIAL_REPOSITORY =
  'SPOTIFY_CREDENTIAL_REPOSITORY' as const;

export interface SpotifyTokens {
  accessToken: string;
  refreshToken: string;
  tokenExpiresAt: Date;
}

export interface StoredSpotifyCredentials extends SpotifyTokens {
  revision: string;
  authorizedAt: Date | null;
  authorizedClientId: string | null;
  checkedAt: Date | null;
  refreshStartedAt: Date | null;
}

export interface SpotifyCredentialRepositoryPort {
  find(userId: string): Promise<StoredSpotifyCredentials | null>;

  claimRefresh(
    userId: string,
    previousStartedAt: Date | null,
    startedAt: Date,
  ): Promise<boolean>;

  releaseRefresh(
    userId: string,
    startedAt: Date,
    restoreTo: Date | null,
  ): Promise<void>;

  rotate(
    userId: string,
    revision: string,
    tokens: SpotifyTokens,
    checkedAt: Date,
  ): Promise<boolean>;

  discard(userId: string, revision: string, rejectedAt: Date): Promise<boolean>;

  listDueForValidation(checkedBefore: Date, limit: number): Promise<string[]>;

  reencryptOutdated(
    limit: number,
  ): Promise<{ reencrypted: number; unreadable: number }>;
}
