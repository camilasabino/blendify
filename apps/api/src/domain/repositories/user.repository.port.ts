import { User } from '@/domain/user/user.entity';

export const USER_REPOSITORY = 'USER_REPOSITORY' as const;

export interface PersistableUser {
  id: string;
  spotifyId: string;
  displayName: string;
  imageUrl?: string;
  accessToken: string;
  refreshToken: string;
  tokenExpiresAt: Date;
  authorizedAt: Date;
  authorizedClientId: string;
}

// Which grant the account holds. Any new authorization or rejection changes it.
export type AccountAuthorization =
  | { status: 'authorized'; since: Date }
  | { status: 'rejected'; since: Date }
  | { status: 'none' };

export interface UserRepositoryPort {
  findById(id: string): Promise<User | null>;

  findBySpotifyId(spotifyId: string): Promise<User | null>;

  deleteById(id: string): Promise<boolean>;

  findAuthorization(id: string): Promise<AccountAuthorization | null>;

  deleteIfAuthorizationIs(
    id: string,
    expected: AccountAuthorization,
  ): Promise<boolean>;

  upsertWithTokens(data: PersistableUser): Promise<User>;

  recordTermsAcceptance(
    id: string,
    version: string,
    acceptedAt: Date,
  ): Promise<boolean>;
}
