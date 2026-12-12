import { Inject, Injectable, Logger } from '@nestjs/common';
import type { ArtistImages } from '@blendify/contracts';
import { CatalogUnavailableError } from '@/domain/errors/catalog-unavailable.error';
import { isSpotifyQuotaError } from '@/domain/genre/catalog-resolve';
import {
  CATALOG_PROVIDER_FACTORY,
  type CatalogProviderFactoryPort,
} from '@/domain/repositories/catalog-provider.port';
import {
  USAGE_STATS_REPOSITORY,
  type UsageStatsRepositoryPort,
} from '@/domain/repositories/usage-stats.repository.port';
import { STATS_TOP_LIMIT } from '@/application/services/usage-stats.policy';

@Injectable()
export class GetStatsArtistImagesUseCase {
  private readonly logger = new Logger(GetStatsArtistImagesUseCase.name);

  constructor(
    @Inject(USAGE_STATS_REPOSITORY)
    private readonly usage: UsageStatsRepositoryPort,
    @Inject(CATALOG_PROVIDER_FACTORY)
    private readonly catalogs: CatalogProviderFactoryPort,
  ) {}

  async execute(userId: string): Promise<ArtistImages> {
    const { topArtists } = await this.usage.getStats(userId, {
      topLimit: STATS_TOP_LIMIT,
    });
    const catalog = this.catalogs.forMarket();
    const images: Record<string, string> = {};
    const urls: Record<string, string> = {};

    for (const { seedKey } of topArtists) {
      try {
        const [artist] = await catalog.getArtistsByIds([seedKey]);
        if (artist?.imageUrl) {
          images[seedKey] = artist.imageUrl;
        }
        if (artist?.externalUrl) {
          urls[seedKey] = artist.externalUrl;
        }
      } catch (error) {
        const message = error instanceof Error ? error.message : String(error);
        this.logger.warn(`Artist image lookup failed: ${message}`);
        if (
          isSpotifyQuotaError(error) ||
          error instanceof CatalogUnavailableError
        ) {
          break;
        }
      }
    }
    return { images, urls };
  }
}
