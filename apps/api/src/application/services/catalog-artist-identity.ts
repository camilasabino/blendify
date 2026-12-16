import {
  artistNamesMatch,
  normalizeArtistName,
  pickUniqueArtistMatch,
} from '@/domain/artist/artist-name-match';
import type { Artist } from '@/domain/artist/artist.entity';
import type { CatalogProviderPort } from '@/domain/repositories/catalog-provider.port';

const ARTIST_IDENTITY_MATCH_WINDOW = 10;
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

  async resolveSeedArtist(name: string): Promise<Artist | null> {
    return pickUniqueArtistMatch(name, await this.candidates(name)) ?? null;
  }

  async resolveCreditedArtist(name: string): Promise<Artist | null> {
    const sameName = (await this.candidates(name)).filter((artist) =>
      artistNamesMatch(artist.name, name),
    );
    const ids = new Set(sameName.map((artist) => artist.id.getValue()));
    return ids.size === 1 ? sameName[0] : null;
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
    const artists = await this.provider.searchArtists(
      name,
      ARTIST_IDENTITY_MATCH_WINDOW,
    );
    return artists.filter((artist) => !isJunkArtist(artist));
  }
}

function isJunkArtist(artist: Artist): boolean {
  const name = artist.name.trim().toLowerCase();
  return !name || JUNK_ARTIST_NAMES.has(name);
}
