import {
  ARTIST_IDENTITY_SEARCH_WINDOW,
  normalizeArtistName,
  pickUnambiguousArtist,
} from '@/domain/artist/artist-name-match';
import type { Artist } from '@/domain/artist/artist.entity';
import type { CatalogProviderPort } from '@/domain/repositories/catalog-provider.port';
import { searchArtistIdentity } from './artist-search-metrics';

const JUNK_ARTIST_NAMES = new Set([
  'various artists',
  'various',
  'unknown',
  'unknown artist',
]);

export class CatalogArtistIdentity {
  private readonly searches = new Map<string, Promise<Artist[]>>();
  private searchesUsed = 0;

  constructor(
    private readonly provider: CatalogProviderPort,
    private searchLimit: number,
  ) {}

  allowSearchesUpTo(limit: number): void {
    this.searchLimit = limit;
  }

  async resolveCreditedArtist(name: string): Promise<Artist | null> {
    return pickUnambiguousArtist(name, await this.candidates(name)) ?? null;
  }

  private candidates(name: string): Promise<Artist[]> {
    const key = normalizeArtistName(name);
    if (!key) {
      return Promise.resolve([]);
    }

    const known = this.searches.get(key);
    if (known) {
      return known;
    }
    if (this.searchesUsed >= this.searchLimit) {
      return Promise.resolve([]);
    }

    this.searchesUsed += 1;
    const search = this.search(name);
    this.searches.set(key, search);
    search.catch(() => this.searches.delete(key));
    return search;
  }

  private async search(name: string): Promise<Artist[]> {
    const { candidates } = await searchArtistIdentity(
      name,
      async () => {
        const artists = await this.provider.searchArtists(
          name,
          ARTIST_IDENTITY_SEARCH_WINDOW,
        );
        return artists.filter((artist) => !isJunkArtist(artist));
      },
      pickUnambiguousArtist,
    );
    return candidates;
  }
}

function isJunkArtist(artist: Artist): boolean {
  const name = artist.name.trim().toLowerCase();
  return !name || JUNK_ARTIST_NAMES.has(name);
}
