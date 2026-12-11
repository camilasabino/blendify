export const SPOTIFY_AUTHORIZATION_VALIDATOR =
  'SPOTIFY_AUTHORIZATION_VALIDATOR' as const;

export type AuthorizationCheck =
  | { status: 'valid' | 'rejected' | 'skipped' | 'unavailable' }
  | { status: 'rate_limited'; retryAfterSeconds: number | null };

export interface SpotifyAuthorizationValidatorPort {
  validate(userId: string, checkedBefore: Date): Promise<AuthorizationCheck>;
}
