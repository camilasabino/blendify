import type { User } from '@/domain/user/user.entity';

export class SpotifyAccessPolicy {
  constructor(
    readonly isPublic: boolean,
    private readonly allowedSpotifyUserIds: ReadonlySet<string>,
  ) {}

  allows(user: Pick<User, 'spotifyId'> | null): boolean {
    if (this.isPublic) {
      return true;
    }
    return user !== null && this.allowedSpotifyUserIds.has(user.spotifyId);
  }
}
