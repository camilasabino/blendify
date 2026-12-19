export type SpotifyOperation =
  'searchArtists' | 'searchTracks' | 'resolveTrack' | 'getArtist' | 'getTrack';

export type FallbackName =
  | 'artist_search_page'
  | 'genre_seed_artists'
  | 'similar_artists'
  | 'seed_artist_top_tracks';

export type SpotifyCall = {
  readonly operation: SpotifyOperation;
  readonly fallback: FallbackName | null;
  requests: number;
  contributed: boolean;
};

export type CatalogYield = {
  tracks?: readonly string[];
  artists?: readonly string[];
};

export type DeliveredTrack = {
  trackId: string;
  artistIds: readonly string[];
};

type OperationCounters = {
  requests: number;
  contributed: number;
  cacheHits: number;
  cacheMisses: number;
};

type FallbackCounters = {
  spotifyRequests: number;
  contributed: number;
  lastfmRequests: number;
};

export type SpendReport = {
  operations: Partial<Record<SpotifyOperation, OperationCounters>>;
  fallbacks: Partial<Record<FallbackName, FallbackCounters>>;
};

export class GenerationSpend {
  private readonly calls: SpotifyCall[] = [];
  private readonly cacheLookups = new Map<
    SpotifyOperation,
    { hits: number; misses: number }
  >();
  private readonly lastfmFallbackRequests = new Map<FallbackName, number>();
  private readonly trackSources = new Map<string, SpotifyCall | null>();
  private readonly artistSources = new Map<string, SpotifyCall | null>();

  startCall(
    operation: SpotifyOperation,
    fallback: FallbackName | null,
  ): SpotifyCall {
    const call = { operation, fallback, requests: 0, contributed: false };
    this.calls.push(call);
    return call;
  }

  countCacheLookup(operation: SpotifyOperation, hit: boolean): void {
    const lookups = this.cacheLookups.get(operation) ?? { hits: 0, misses: 0 };
    lookups[hit ? 'hits' : 'misses'] += 1;
    this.cacheLookups.set(operation, lookups);
  }

  countLastfmFallbackRequest(fallback: FallbackName): void {
    this.lastfmFallbackRequests.set(
      fallback,
      (this.lastfmFallbackRequests.get(fallback) ?? 0) + 1,
    );
  }

  addSource(source: CatalogYield, call: SpotifyCall | null): void {
    for (const id of source.tracks ?? []) {
      if (!this.trackSources.has(id)) {
        this.trackSources.set(id, call);
      }
    }
    for (const id of source.artists ?? []) {
      if (!this.artistSources.has(id)) {
        this.artistSources.set(id, call);
      }
    }
  }

  report(delivered: readonly DeliveredTrack[]): SpendReport {
    this.markContributions(delivered);
    const report: SpendReport = { operations: {}, fallbacks: {} };

    for (const [operation, lookups] of this.cacheLookups) {
      const counters = operationCounters(report, operation);
      counters.cacheHits = lookups.hits;
      counters.cacheMisses = lookups.misses;
    }
    for (const call of this.calls) {
      if (call.requests === 0) {
        continue;
      }
      const contributed = call.contributed ? 1 : 0;
      const counters = operationCounters(report, call.operation);
      counters.requests += call.requests;
      counters.contributed += contributed;
      if (call.fallback) {
        const fallback = fallbackCounters(report, call.fallback);
        fallback.spotifyRequests += call.requests;
        fallback.contributed += contributed;
      }
    }
    for (const [name, requests] of this.lastfmFallbackRequests) {
      fallbackCounters(report, name).lastfmRequests = requests;
    }

    return report;
  }

  private markContributions(delivered: readonly DeliveredTrack[]): void {
    for (const track of delivered) {
      markContributed(this.trackSources.get(track.trackId));
      for (const artistId of track.artistIds) {
        markContributed(this.artistSources.get(artistId));
      }
    }
  }
}

function markContributed(call: SpotifyCall | null | undefined): void {
  if (call) {
    call.contributed = true;
  }
}

function operationCounters(
  report: SpendReport,
  operation: SpotifyOperation,
): OperationCounters {
  return (report.operations[operation] ??= {
    requests: 0,
    contributed: 0,
    cacheHits: 0,
    cacheMisses: 0,
  });
}

function fallbackCounters(
  report: SpendReport,
  name: FallbackName,
): FallbackCounters {
  return (report.fallbacks[name] ??= {
    spotifyRequests: 0,
    contributed: 0,
    lastfmRequests: 0,
  });
}
