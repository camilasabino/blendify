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

export interface UserRepositoryPort {
  findById(id: string): Promise<User | null>;

  findBySpotifyId(spotifyId: string): Promise<User | null>;

  deleteById(id: string): Promise<boolean>;

  upsertWithTokens(data: PersistableUser): Promise<User>;

  recordTermsAcceptance(
    id: string,
    version: string,
    acceptedAt: Date,
  ): Promise<boolean>;
}
