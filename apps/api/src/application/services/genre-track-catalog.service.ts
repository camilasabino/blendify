import { Inject, Injectable, Logger, Optional } from '@nestjs/common';
import {
  RANDOM_SOURCE,
  type RandomSource,
  systemRandom,
} from '@/domain/services/random-source';
import {
  emptySelectionFilters,
  type PopularityMode,
  type SelectionFilters,
} from '@melofuse/contracts';
import { Artist } from '@/domain/artist/artist.entity';
import { discoveryFailureLog } from '@/application/services/discovery-failure-log';
import { BusinessRuleError } from '@/domain/errors/business-rule.error';
import { DiscoveryProviderError } from '@/domain/errors/discovery-provider.error';
import { CatalogUnavailableError } from '@/domain/errors/catalog-unavailable.error';
import { CatalogWorkBudgetExhaustedError } from '@/domain/errors/catalog-work-budget.error';
import {
  isFatalCatalogError,
  isSpotifyQuotaError,
  resolveCatalogRef,
  resolveChartIntoPool,
  seedResolveAttemptLimit,
} from '@/domain/genre/catalog-resolve';
import { CatalogChartCursor } from '@/domain/genre/catalog-window';
import {
  AcceptedTrackPool,
  type TrackAcceptance,
} from '@/domain/services/accepted-track-pool';
import {
  type CatalogGenre,
  genreTrackGroupKey,
} from '@/domain/genre/genre-catalog';
import { tracksPerSeedArtist } from '@/domain/genre/genre-playlist-generation.service';
import { primaryArtistName } from '@/domain/discovery/similar-track-query';
import {
  type CatalogTrackCandidate,
  type DiscoveryArtistIdentity,
  DISCOVERY_CATALOG,
  type DiscoveryCatalogPort,
  type SimilarArtistCandidate,
} from '@/domain/repositories/discovery-catalog.port';
import {
  CATALOG_MATCH_SEARCH_LIMIT,
  type CatalogProviderPort,
} from '@/domain/repositories/catalog-provider.port';
import {
  PROVIDER_QUOTA,
  type ProviderQuotaPort,
} from '@/domain/repositories/provider-quota.port';
import { Track } from '@/domain/track/track.entity';
import { GENRE_MIX_MAX_TRACKS_PER_ARTIST } from '@/domain/genre/genre-generation.constants';
import { MAX_GENRES } from '@/domain/constants';
import {
  trackSelectionFilters,
  withTrackSelectionFilters,
} from '@/domain/selection-filters/track-selection-filters';
import { ArtistFilterQualifier } from './artist-filter-qualifier';
import { CatalogArtistIdentity } from './catalog-artist-identity';
import { ArtistTagLookup } from './artist-tag-lookup';
import { RegionalGenreArtistPool } from './regional-genre-artist-pool';

const SPOTIFY_VARIOUS_ARTISTS_ARTIST_ID = '0LyfQWJT6nXafLPZqxe9Of';

const GENRE_TAG_TRACK_CANDIDATE_LIMIT = 100;
const REGIONAL_ARTIST_EXPANSION_LIMIT = 2;
const SEED_ARTIST_FALLBACK_RATIO = 0.35;
const MIN_SEED_ARTIST_FALLBACK_LIMIT = 5;
const MAX_SEED_ARTIST_FALLBACK_LIMIT = 8;
const SEED_ARTIST_CANDIDATE_BUFFER = 4;
const MIN_SEED_ARTIST_CANDIDATE_LIMIT = 10;
const MAX_SEED_ARTIST_CANDIDATE_LIMIT = 16;
const MAX_ARTIST_IDENTITY_SEARCHES_PER_GENERATION =
  MAX_GENRES * MAX_SEED_ARTIST_CANDIDATE_LIMIT;
const ARTIST_CHART_TRACK_LIMIT = 50;
const ARTIST_CHART_LOOKUP_CONCURRENCY = 4;

export interface GenreTrackCatalogResult {
  tracksByGenre: Map<string, Track[]>;
  coverCandidates: Map<string, string | undefined>;
}

/** `null` skips this candidate and continues; `'stop'` ends the seed-fanout loop early (quota hit). */
type SeedFanoutOutcome<T> = T | null | 'stop';

type GenreArtistFilters = {
  regionalPool: RegionalGenreArtistPool | null;
  vocalQualifier: ArtistFilterQualifier | null;
};

type RegionalArtistSource = {
  artist: SimilarArtistCandidate;
  catalogArtistId?: string | null;
  cursor: CatalogChartCursor<CatalogTrackCandidate>;
  accepted: number;
  exhausted: boolean;
};

@Injectable()
export class GenreTrackCatalogService {
  private readonly logger = new Logger(GenreTrackCatalogService.name);

  constructor(
    @Inject(DISCOVERY_CATALOG)
    private readonly discoveryCatalog: DiscoveryCatalogPort,
    @Inject(PROVIDER_QUOTA) private readonly quota: ProviderQuotaPort,
    @Optional()
    @Inject(RANDOM_SOURCE)
    private readonly random: RandomSource = systemRandom,
  ) {}

  async resolve(
    provider: CatalogProviderPort,
    genres: CatalogGenre[],
    popularity: PopularityMode,
    tracksPerSeed: number,
    options?: {
      filters?: SelectionFilters;
      onMatched?: (matched: number) => void;
      acceptTrack?: TrackAcceptance;
    },
  ): Promise<GenreTrackCatalogResult> {
    this.quota.assertAvailable();
    if (!this.discoveryCatalog.isConfigured()) {
      throw BusinessRuleError.genreLookupUnavailable({
        reason: 'not_configured',
      });
    }

    const filters = options?.filters ?? emptySelectionFilters();
    const artistFilters = this.artistFilters(filters);
    const identity = new CatalogArtistIdentity(provider, 0);
    const acceptTrack = withTrackSelectionFilters(
      trackSelectionFilters(filters),
      options?.acceptTrack,
    );

    const tracksByGenre = new Map<string, Track[]>();
    const coverCandidates = new Map<string, string | undefined>();
    let matched = 0;
    const totalNeeded = genres.length * tracksPerSeed;
    const claimedKeys = new Set<string>();

    // Serial genre fetches keep Spotify Dev Mode quota usage predictable.
    for (const [index, genre] of genres.entries()) {
      this.quota.assertAvailable();
      identity.allowSearchesUpTo(
        Math.floor(
          (MAX_ARTIST_IDENTITY_SEARCHES_PER_GENERATION * (index + 1)) /
            genres.length,
        ),
      );
      const baseMatched = matched;
      const pool = new AcceptedTrackPool(tracksPerSeed, {
        maxPerArtist: GENRE_MIX_MAX_TRACKS_PER_ARTIST,
        claimedKeys,
        accepts: (track) =>
          !this.isJunkTrack(track) && (acceptTrack?.(track) ?? true),
      });
      const result = await this.resolveGenre(
        provider,
        identity,
        genre,
        popularity,
        pool,
        artistFilters,
        () => {
          matched = Math.min(totalNeeded, baseMatched + pool.size);
          options?.onMatched?.(matched);
        },
      );
      matched = Math.min(totalNeeded, baseMatched + result.tracks.length);
      options?.onMatched?.(matched);
      tracksByGenre.set(result.genreKey, result.tracks);
      coverCandidates.set(result.genreKey, result.coverUrl);
    }

    if (
      Array.from(tracksByGenre.values()).every((tracks) => tracks.length === 0)
    ) {
      this.quota.assertAvailable();
    }
    artistFilters.vocalQualifier?.assertEnforceable();

    return { tracksByGenre, coverCandidates };
  }

  /**
   * One Last.fm top-tags lookup per artist serves every artist-level check:
   * genre qualification, region evidence and female vocals.
   */
  private artistFilters(filters: SelectionFilters): GenreArtistFilters {
    const tags = new ArtistTagLookup(this.discoveryCatalog, this.logger);
    if (filters.region) {
      return {
        regionalPool: new RegionalGenreArtistPool(
          this.discoveryCatalog,
          filters.region,
          this.logger,
          { femaleVocals: filters.femaleVocals, tags },
        ),
        vocalQualifier: null,
      };
    }
    return {
      regionalPool: null,
      vocalQualifier: filters.femaleVocals
        ? new ArtistFilterQualifier({ region: null, femaleVocals: true }, tags)
        : null,
    };
  }

  private async resolveGenre(
    provider: CatalogProviderPort,
    identity: CatalogArtistIdentity,
    genre: CatalogGenre,
    popularity: PopularityMode,
    pool: AcceptedTrackPool,
    { regionalPool, vocalQualifier }: GenreArtistFilters,
    onMatched: () => void,
  ): Promise<{
    genreKey: string;
    tracks: Track[];
    coverUrl: string | undefined;
  }> {
    const genreKey = genreTrackGroupKey(genre.id);
    const regionalArtists = regionalPool
      ? await this.resolveRegionalArtistTracks(
          provider,
          identity,
          regionalPool,
          genre.id,
          popularity,
          pool,
          onMatched,
        )
      : null;
    if (!regionalPool) {
      await this.resolveTagTracks(
        provider,
        genre,
        popularity,
        pool,
        vocalQualifier,
        onMatched,
      );
    }

    let coverUrl: string | undefined;
    if (!pool.isFull) {
      this.quota.assertAvailable();
      coverUrl = await this.resolveSeedArtistTracks(
        provider,
        identity,
        genre,
        pool,
        regionalArtists ?? vocalQualifier,
      );
      onMatched();
    }

    const tracks = pool.tracks;
    if (!coverUrl) {
      coverUrl = tracks.find((track) => track.albumImageUrl)?.albumImageUrl;
    }

    return { genreKey, tracks, coverUrl };
  }

  private async resolveTagTracks(
    provider: CatalogProviderPort,
    genre: CatalogGenre,
    popularity: PopularityMode,
    pool: AcceptedTrackPool,
    vocalQualifier: ArtistFilterQualifier | null,
    onMatched: () => void,
  ): Promise<void> {
    try {
      const chart = await this.discoveryCatalog.getTopTracksForTag(
        genre.id,
        GENRE_TAG_TRACK_CANDIDATE_LIMIT,
      );
      await resolveChartIntoPool(
        provider,
        new CatalogChartCursor(chart, popularity, this.random),
        pool,
        {
          onProgress: onMatched,
          admit: vocalQualifier
            ? (refs) => admitQualifiedArtists(vocalQualifier, refs, chartArtist)
            : undefined,
        },
      );
    } catch (error) {
      if (isFatalCatalogError(error)) {
        throw error;
      }
      this.logger.warn(
        error instanceof DiscoveryProviderError
          ? discoveryFailureLog('lastfm_chart_failed', error)
          : `Tag chart resolve failed: ${errorMessage(error)}`,
      );
    }
  }

  /**
   * Explores qualified regional artists progressively: deeper into each
   * artist chart, then further down the regional artist ranking, within one
   * Spotify resolve budget per genre. Never leaves the selected region.
   */
  private async resolveRegionalArtistTracks(
    provider: CatalogProviderPort,
    identity: CatalogArtistIdentity,
    regionalPool: RegionalGenreArtistPool,
    genreId: string,
    popularity: PopularityMode,
    pool: AcceptedTrackPool,
    onMatched: () => void,
  ): Promise<SimilarArtistCandidate[]> {
    const step = pool.target + SEED_ARTIST_CANDIDATE_BUFFER;
    const sources: RegionalArtistSource[] = [];
    let attemptsLeft = seedResolveAttemptLimit(pool.target);
    let qualified: SimilarArtistCandidate[] = [];

    for (let expansion = 0; ; expansion += 1) {
      const next = await regionalPool.qualifiedArtists(
        genreId,
        step * (expansion + 1),
      );
      if (expansion > 0 && next.length === qualified.length) {
        break;
      }

      const added = next.slice(qualified.length);
      const charts = await this.loadArtistCharts(added);
      sources.push(
        ...charts.map((chart, index) => ({
          artist: added[index],
          cursor: new CatalogChartCursor(chart, popularity, this.random),
          accepted: 0,
          exhausted: false,
        })),
      );
      qualified = next;

      attemptsLeft -= await this.resolveRegionalSources(
        provider,
        identity,
        sources,
        pool,
        attemptsLeft,
        onMatched,
      );
      if (
        pool.isFull ||
        attemptsLeft <= 0 ||
        expansion >= REGIONAL_ARTIST_EXPANSION_LIMIT
      ) {
        break;
      }
    }

    return qualified;
  }

  private async resolveRegionalSources(
    provider: CatalogProviderPort,
    identity: CatalogArtistIdentity,
    sources: RegionalArtistSource[],
    pool: AcceptedTrackPool,
    maxAttempts: number,
    onMatched: () => void,
  ): Promise<number> {
    let attempted = 0;

    while (!pool.isFull && attempted < maxAttempts) {
      const layer = this.nextRegionalLayer(sources);
      if (layer.length === 0) {
        break;
      }

      for (const { source, entry } of layer) {
        if (pool.isFull || attempted >= maxAttempts) {
          break;
        }
        if (source.catalogArtistId === undefined) {
          source.catalogArtistId = await this.catalogArtistId(
            identity,
            source.artist,
          );
        }
        const artistId = source.catalogArtistId;
        if (artistId === null) {
          source.exhausted = true;
          continue;
        }

        source.cursor.markAttempted(entry);
        attempted += 1;
        const track = await resolveCatalogRef(provider, entry, artistId);
        if (track?.artistId.getValue() === artistId && pool.offer(track)) {
          source.accepted += 1;
          onMatched();
        }
      }
    }

    return attempted;
  }

  private async catalogArtistId(
    identity: CatalogArtistIdentity,
    artist: SimilarArtistCandidate,
  ): Promise<string | null> {
    try {
      const match = await identity.resolveCreditedArtist(artist.name);
      return match?.id.getValue() ?? null;
    } catch (error) {
      if (
        isFatalCatalogError(error) ||
        error instanceof CatalogWorkBudgetExhaustedError
      ) {
        throw error;
      }
      this.logger.warn(
        `Regional artist resolve failed: ${errorMessage(error)}`,
      );
      return null;
    }
  }

  /** One round-robin window per artist: first picks of every artist come first. */
  private nextRegionalLayer(
    sources: RegionalArtistSource[],
  ): Array<{ source: RegionalArtistSource; entry: CatalogTrackCandidate }> {
    const windows = sources.map((source) => {
      const open = GENRE_MIX_MAX_TRACKS_PER_ARTIST - source.accepted;
      if (source.exhausted || open <= 0) {
        return [];
      }
      const window = source.cursor.next(open).slice(0, open);
      source.exhausted = window.length === 0;
      return window.map((entry) => ({ source, entry }));
    });
    const layer: Array<{
      source: RegionalArtistSource;
      entry: CatalogTrackCandidate;
    }> = [];

    for (let round = 0; round < GENRE_MIX_MAX_TRACKS_PER_ARTIST; round += 1) {
      for (const window of windows) {
        const pick = window[round];
        if (pick) {
          layer.push(pick);
        }
      }
    }
    return layer;
  }

  private async loadArtistCharts(
    artists: SimilarArtistCandidate[],
  ): Promise<CatalogTrackCandidate[][]> {
    const charts: CatalogTrackCandidate[][] = [];
    for (
      let start = 0;
      start < artists.length;
      start += ARTIST_CHART_LOOKUP_CONCURRENCY
    ) {
      const batch = artists.slice(
        start,
        start + ARTIST_CHART_LOOKUP_CONCURRENCY,
      );
      const loaded = await Promise.all(
        batch.map((artist) => this.loadArtistChart(artist)),
      );
      charts.push(...loaded.map((result) => result.tracks));
      if (loaded.some((result) => result.stop)) {
        break;
      }
    }
    return charts;
  }

  private async loadArtistChart(
    artist: SimilarArtistCandidate,
  ): Promise<{ tracks: CatalogTrackCandidate[]; stop: boolean }> {
    try {
      return {
        tracks: await this.discoveryCatalog.getTopTracksForArtist(
          artist,
          ARTIST_CHART_TRACK_LIMIT,
        ),
        stop: false,
      };
    } catch (error) {
      this.logger.warn(
        error instanceof DiscoveryProviderError
          ? discoveryFailureLog('lastfm_chart_failed', error)
          : `Artist chart lookup failed: ${errorMessage(error)}`,
      );
      return {
        tracks: [],
        stop:
          error instanceof DiscoveryProviderError &&
          (error.category === 'authentication' ||
            error.category === 'rate_limited'),
      };
    }
  }

  /** Returns the cover of the first seed artist when the fallback ran. */
  private async resolveSeedArtistTracks(
    provider: CatalogProviderPort,
    identity: CatalogArtistIdentity,
    genre: CatalogGenre,
    pool: AcceptedTrackPool,
    artistSource: SimilarArtistCandidate[] | ArtistFilterQualifier | null,
  ): Promise<string | undefined> {
    // Each fallback seed costs Spotify searches, so cap fan-out tightly and
    // resolve seed artists lazily until the genre target is met.
    const seedLimit = Math.min(
      MAX_SEED_ARTIST_FALLBACK_LIMIT,
      Math.max(
        MIN_SEED_ARTIST_FALLBACK_LIMIT,
        Math.ceil(pool.target * SEED_ARTIST_FALLBACK_RATIO),
      ),
    );
    const candidates = await this.seedArtistCandidates(
      genre,
      seedLimit,
      artistSource,
    );
    const tracksPerArtist = tracksPerSeedArtist(pool.target, seedLimit);
    const seen = new Set<string>();
    let resolvedArtists = 0;
    let coverUrl: string | undefined;

    for (const candidate of candidates) {
      if (pool.isFull || resolvedArtists >= seedLimit) {
        break;
      }
      this.quota.assertAvailable();

      const artist = await this.resolveOneSeedArtist(
        identity,
        candidate.name,
        seen,
        pool.size,
      );
      if (artist === 'stop') {
        break;
      }
      if (!artist) {
        continue;
      }
      resolvedArtists += 1;
      if (resolvedArtists === 1) {
        coverUrl = artist.imageUrl;
      }

      this.quota.assertAvailable();
      const page = await this.searchTracksForSeedArtist(
        provider,
        artist,
        pool.size,
      );
      if (page === 'stop') {
        break;
      }
      if (page !== null) {
        this.offerSeedArtistTracks(page, artist, tracksPerArtist, pool);
      }
    }

    return coverUrl;
  }

  private async searchTracksForSeedArtist(
    provider: CatalogProviderPort,
    artist: Artist,
    collectedCount: number,
  ): Promise<SeedFanoutOutcome<Track[]>> {
    try {
      return await provider.searchTracks(`artist:"${artist.name}"`, {
        limit: CATALOG_MATCH_SEARCH_LIMIT,
        offset: 0,
      });
    } catch (error) {
      if (error instanceof CatalogUnavailableError) {
        throw error;
      }
      if (isSpotifyQuotaError(error)) {
        if (collectedCount === 0) {
          throw error;
        }
        return 'stop';
      }
      this.logger.warn(
        `Genre artist search failed: ${
          error instanceof Error ? error.message : String(error)
        }`,
      );
      return null;
    }
  }

  private offerSeedArtistTracks(
    page: Track[],
    artist: Artist,
    tracksPerArtist: number,
    pool: AcceptedTrackPool,
  ): void {
    const artistId = artist.id.getValue();
    let offered = 0;

    for (const track of page) {
      if (pool.isFull || offered >= tracksPerArtist) {
        break;
      }
      if (track.artistId.getValue() === artistId && pool.offer(track)) {
        offered += 1;
      }
    }
  }

  private async seedArtistCandidates(
    genre: CatalogGenre,
    limit: number,
    artistSource: SimilarArtistCandidate[] | ArtistFilterQualifier | null,
  ): Promise<SimilarArtistCandidate[]> {
    const candidateLimit = Math.min(
      MAX_SEED_ARTIST_CANDIDATE_LIMIT,
      Math.max(
        limit + SEED_ARTIST_CANDIDATE_BUFFER,
        MIN_SEED_ARTIST_CANDIDATE_LIMIT,
      ),
    );

    try {
      if (Array.isArray(artistSource)) {
        return artistSource.slice(0, candidateLimit);
      }
      const candidates = await this.discoveryCatalog.getTopArtistsForTag(
        genre.id,
        candidateLimit,
      );
      return artistSource
        ? await admitQualifiedArtists(artistSource, candidates, (c) => c)
        : candidates;
    } catch (error) {
      if (isFatalCatalogError(error)) {
        throw error;
      }
      this.logger.warn(
        error instanceof DiscoveryProviderError
          ? discoveryFailureLog('lastfm_chart_failed', error)
          : `Genre seed artist resolve failed: ${errorMessage(error)}`,
      );
      return [];
    }
  }

  private async resolveOneSeedArtist(
    identity: CatalogArtistIdentity,
    candidateName: string,
    seen: Set<string>,
    resolvedCount: number,
  ): Promise<SeedFanoutOutcome<Artist>> {
    try {
      const match = await identity.resolveCreditedArtist(candidateName);
      if (!match) {
        return null;
      }
      const id = match.id.getValue();
      if (seen.has(id)) {
        return null;
      }
      seen.add(id);
      return match;
    } catch (error) {
      if (error instanceof CatalogUnavailableError) {
        throw error;
      }
      if (isSpotifyQuotaError(error)) {
        if (resolvedCount === 0) {
          throw error;
        }
        return 'stop';
      }
      this.logger.warn(
        `Seed artist resolve failed: ${
          error instanceof Error ? error.message : String(error)
        }`,
      );
      return null;
    }
  }

  private isJunkTrack(track: Track): boolean {
    const artistName = track.artistName.trim().toLowerCase();
    return (
      artistName === 'various artists' ||
      artistName === 'various' ||
      track.artistId.getValue() === SPOTIFY_VARIOUS_ARTISTS_ARTIST_ID
    );
  }
}

async function admitQualifiedArtists<T>(
  qualifier: ArtistFilterQualifier,
  candidates: T[],
  identityOf: (candidate: T) => DiscoveryArtistIdentity,
): Promise<T[]> {
  await qualifier.prefetch(candidates.map(identityOf));
  const verdicts = await Promise.all(
    candidates.map((candidate) => qualifier.qualifies(identityOf(candidate))),
  );
  return candidates.filter((_, index) => verdicts[index]);
}

function chartArtist(ref: CatalogTrackCandidate): DiscoveryArtistIdentity {
  return { name: primaryArtistName(ref.artistName) || ref.artistName };
}

function errorMessage(error: unknown): string {
  return error instanceof Error ? error.message : String(error);
}
