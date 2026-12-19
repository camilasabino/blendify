import { Global, Module } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { ACCOUNT_DELETION_LEDGER } from '@/domain/repositories/account-deletion-ledger.port';
import { CATALOG_PROVIDER_FACTORY } from '@/domain/repositories/catalog-provider.port';
import { MUSIC_PROVIDER_FACTORY } from '@/domain/repositories/music-provider.factory.port';
import { PLAYLIST_REPOSITORY } from '@/domain/repositories/playlist.repository.port';
import { PROVIDER_QUOTA } from '@/domain/repositories/provider-quota.port';
import { USER_REPOSITORY } from '@/domain/repositories/user.repository.port';
import { USAGE_STATS_REPOSITORY } from '@/domain/repositories/usage-stats.repository.port';
import { DISCOVERY_CATALOG } from '@/domain/repositories/discovery-catalog.port';
import { RedisCacheService } from '@/infrastructure/cache/redis-cache.service';
import { RedisConnection } from '@/infrastructure/cache/redis-connection';
import { SpotifyTokenService } from '@/infrastructure/auth/spotify-token.service';
import { LastFmClient } from '@/infrastructure/lastfm/lastfm.client';
import { LastFmCache } from '@/infrastructure/lastfm/lastfm-cache';
import { LastFmRequestBudget } from '@/infrastructure/lastfm/lastfm-request-budget';
import { PrismaSpotifyCredentialRepository } from '@/infrastructure/persistence/prisma-spotify-credential.repository';
import { PrismaAccountDeletionLedgerRepository } from '@/infrastructure/persistence/prisma-account-deletion-ledger.repository';
import { PrismaPlaylistRepository } from '@/infrastructure/persistence/prisma-playlist.repository';
import { PrismaService } from '@/infrastructure/persistence/prisma.service';
import { PrismaUsageStatsRepository } from '@/infrastructure/persistence/prisma-usage-stats.repository';
import { PrismaUserRepository } from '@/infrastructure/persistence/prisma-user.repository';
import {
  parseTokenEncryptionKey,
  TOKEN_ENCRYPTION_KEY,
  TOKEN_ENCRYPTION_PREVIOUS_KEY,
} from '@/config/token-encryption.config';
import { SPOTIFY_AUTHORIZATION_VALIDATOR } from '@/domain/repositories/spotify-authorization.validator.port';
import { SPOTIFY_CREDENTIAL_REPOSITORY } from '@/domain/repositories/spotify-credential.repository.port';
import { USER_DATA_CACHE } from '@/domain/repositories/user-data-cache.port';
import { TokenCipher } from '@/infrastructure/security/token-cipher';
import { SpotifyAppTokenProvider } from '@/infrastructure/spotify/spotify-app-token.provider';
import { SpotifyAuthClient } from '@/infrastructure/spotify/spotify-auth.client';
import { SpotifyMusicProvider } from '@/infrastructure/spotify/spotify-music.provider';
import { SpotifyQuotaService } from '@/infrastructure/spotify/spotify-quota.service';

const providers = [
  PrismaService,
  PrismaUserRepository,
  PrismaAccountDeletionLedgerRepository,
  PrismaSpotifyCredentialRepository,
  PrismaPlaylistRepository,
  PrismaUsageStatsRepository,
  RedisConnection,
  SpotifyAuthClient,
  SpotifyTokenService,
  SpotifyAppTokenProvider,
  LastFmClient,
  SpotifyMusicProvider,
  SpotifyQuotaService,
];

function tokenCipher(config: ConfigService): TokenCipher {
  const previous = config.get<string>(TOKEN_ENCRYPTION_PREVIOUS_KEY)?.trim();
  return new TokenCipher(
    parseTokenEncryptionKey(
      config.get<string>(TOKEN_ENCRYPTION_KEY),
      TOKEN_ENCRYPTION_KEY,
    ),
    previous
      ? parseTokenEncryptionKey(previous, TOKEN_ENCRYPTION_PREVIOUS_KEY)
      : undefined,
  );
}

const bindings = [
  { provide: TokenCipher, inject: [ConfigService], useFactory: tokenCipher },
  {
    provide: SPOTIFY_CREDENTIAL_REPOSITORY,
    useExisting: PrismaSpotifyCredentialRepository,
  },
  {
    provide: SPOTIFY_AUTHORIZATION_VALIDATOR,
    useExisting: SpotifyTokenService,
  },
  { provide: USER_DATA_CACHE, useExisting: RedisCacheService },
  {
    provide: RedisCacheService,
    inject: [
      RedisConnection,
      ConfigService,
      PrismaAccountDeletionLedgerRepository,
    ],
    useFactory: (
      connection: RedisConnection,
      config: ConfigService,
      deletions: PrismaAccountDeletionLedgerRepository,
    ) =>
      new RedisCacheService(
        connection,
        config.get<string>('NODE_ENV') === 'production'
          ? 'fail-closed'
          : 'memory',
        deletions,
      ),
  },
  {
    provide: LastFmCache,
    inject: [RedisConnection],
    useFactory: (connection: RedisConnection) => new LastFmCache(connection),
  },
  {
    provide: LastFmRequestBudget,
    inject: [RedisConnection],
    useFactory: (connection: RedisConnection) =>
      new LastFmRequestBudget(connection),
  },
  { provide: MUSIC_PROVIDER_FACTORY, useExisting: SpotifyMusicProvider },
  { provide: CATALOG_PROVIDER_FACTORY, useExisting: SpotifyMusicProvider },
  { provide: PLAYLIST_REPOSITORY, useExisting: PrismaPlaylistRepository },
  { provide: USER_REPOSITORY, useExisting: PrismaUserRepository },
  {
    provide: ACCOUNT_DELETION_LEDGER,
    useExisting: PrismaAccountDeletionLedgerRepository,
  },
  {
    provide: USAGE_STATS_REPOSITORY,
    useExisting: PrismaUsageStatsRepository,
  },
  { provide: DISCOVERY_CATALOG, useExisting: LastFmClient },
  { provide: PROVIDER_QUOTA, useExisting: SpotifyQuotaService },
];

@Global()
@Module({
  providers: [...providers, ...bindings],
  exports: [...providers, ...bindings],
})
export class InfrastructureModule {}
