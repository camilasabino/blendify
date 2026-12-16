import { Inject, Injectable, Logger } from '@nestjs/common';
import type { RecipeArtwork, RecipeArtworkRequest } from '@melofuse/contracts';
import { isFatalCatalogError } from '@/domain/genre/catalog-resolve';
import {
  CATALOG_PROVIDER_FACTORY,
  type CatalogProviderFactoryPort,
  type CatalogProviderPort,
} from '@/domain/repositories/catalog-provider.port';

type ImageMap = Record<string, string>;

@Injectable()
export class LookupRecipeArtworkUseCase {
  private readonly logger = new Logger(LookupRecipeArtworkUseCase.name);

  constructor(
    @Inject(CATALOG_PROVIDER_FACTORY)
    private readonly catalogs: CatalogProviderFactoryPort,
  ) {}

  async execute(input: RecipeArtworkRequest): Promise<RecipeArtwork> {
    const artistIds = uniqueIds(input.artistIds);
    const trackIds = uniqueIds(input.trackIds);
    if (artistIds.length === 0 && trackIds.length === 0) {
      return { artists: {}, tracks: {} };
    }

    const catalog = this.catalogs.forMarket();
    const artists = await this.collect(artistIds, (id) =>
      this.artistImage(catalog, id),
    );
    if (artists.stopped) {
      return { artists: artists.images, tracks: {} };
    }

    const tracks = await this.collect(trackIds, (id) =>
      this.trackImage(catalog, id),
    );
    return { artists: artists.images, tracks: tracks.images };
  }

  private async artistImage(
    catalog: CatalogProviderPort,
    id: string,
  ): Promise<string | null> {
    const [artist] = await catalog.getArtistsByIds([id]);
    return httpsImage(artist?.imageUrl);
  }

  private async trackImage(
    catalog: CatalogProviderPort,
    id: string,
  ): Promise<string | null> {
    const [track] = await catalog.getTracksByIds([id]);
    return httpsImage(track?.albumImageUrl);
  }

  private async collect(
    ids: readonly string[],
    load: (id: string) => Promise<string | null>,
  ): Promise<{ images: ImageMap; stopped: boolean }> {
    const images: ImageMap = {};
    for (const id of ids) {
      try {
        const image = await load(id);
        if (image) {
          images[id] = image;
        }
      } catch (error) {
        if (isFatalCatalogError(error)) {
          return { images, stopped: true };
        }
        const message = error instanceof Error ? error.message : String(error);
        this.logger.warn(`Recipe artwork lookup failed: ${message}`);
      }
    }
    return { images, stopped: false };
  }
}

function uniqueIds(ids: readonly string[]): string[] {
  const seen = new Set<string>();
  const unique: string[] = [];
  for (const id of ids) {
    if (seen.has(id)) {
      continue;
    }
    seen.add(id);
    unique.push(id);
  }
  return unique;
}

function httpsImage(url: string | undefined): string | null {
  const trimmed = url?.trim();
  if (!trimmed?.startsWith('https://')) {
    return null;
  }
  return trimmed;
}
