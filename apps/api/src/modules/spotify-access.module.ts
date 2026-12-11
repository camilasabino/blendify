import { Global, Logger, Module } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { APP_GUARD } from '@nestjs/core';
import {
  GUEST_SPOTIFY_ACCESS_ENABLED,
  parseGuestSpotifyAccessEnabled,
  parseSpotifyAllowedUserIds,
  SPOTIFY_ALLOWED_USER_IDS,
} from '@/config/spotify-access.config';
import { SpotifyAccessPolicy } from '@/domain/access/spotify-access.policy';
import { SpotifyAccessGuard } from '@/presentation/guards/spotify-access.guard';

export function createSpotifyAccessPolicy(
  config: ConfigService,
): SpotifyAccessPolicy {
  const isPublic = parseGuestSpotifyAccessEnabled(
    config.get<string>(GUEST_SPOTIFY_ACCESS_ENABLED),
  );
  const allowedUserIds = parseSpotifyAllowedUserIds(
    config.get<string>(SPOTIFY_ALLOWED_USER_IDS),
  );
  if (!isPublic && allowedUserIds.size === 0) {
    new Logger('SpotifyAccess').warn(
      `${SPOTIFY_ALLOWED_USER_IDS} is empty: no account can use Spotify-backed features.`,
    );
  }
  return new SpotifyAccessPolicy(isPublic, allowedUserIds);
}

@Global()
@Module({
  providers: [
    {
      provide: SpotifyAccessPolicy,
      inject: [ConfigService],
      useFactory: createSpotifyAccessPolicy,
    },
    { provide: APP_GUARD, useClass: SpotifyAccessGuard },
  ],
  exports: [SpotifyAccessPolicy],
})
export class SpotifyAccessModule {}
