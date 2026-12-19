import {
  Injectable,
  Logger,
  type OnModuleDestroy,
  type OnModuleInit,
} from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { AxiosInstance, isAxiosError } from 'axios';
import {
  recordCacheLookup,
  recordProviderError,
  recordProviderRequest,
  recordProviderRetry,
} from '@/application/services/generation-metrics';
import {
  isGenerationCancelled,
  throwIfGenerationCancelled,
  holdUntilSettled,
} from '@/application/services/generation-cancellation';
import { currentRequestId } from '@/application/services/request-correlation';
import {
  DiscoveryProviderError,
  isDiscoveryHalt,
} from '@/domain/errors/discovery-provider.error';
import { createOutboundHttp } from '@/infrastructure/http/outbound-http.logging';
import type {
  ArtistTagCandidate,
  CatalogTrackCandidate,
  DiscoveryArtistIdentity,
  DiscoveryCatalogPort,
  SimilarArtistCandidate,
  SimilarTrackCandidate,
} from '@/domain/repositories/discovery-catalog.port';
import {
  artistNameVariants,
  buildSimilarTrackQueryVariants,
} from '@/domain/discovery/similar-track-query';
import { LASTFM_ENABLED, parseLastFmEnabled } from '@/config/lastfm.config';
import { LastFmCache } from './lastfm-cache';
import { lastFmCacheKey } from './lastfm-cache-keys';
import { encodeLastFmParam } from './lastfm-params';
import {
  classifyLastFmTransport,
  decideLastFmBody,
  retryAfterMs,
} from './lastfm-failure';
import {
  LastFmRequestBudget,
  type LastFmAdmission,
} from './lastfm-request-budget';

type LastFmArtistNode = {
  name?: string;
  mbid?: string;
  match?: string | number;
  url?: string;
};

type LastFmSimilarResponse = {
  similarartists?: {
    artist?: LastFmArtistNode | LastFmArtistNode[];
  };
  error?: number;
  message?: string;
};

type LastFmSimilarTrackNode = {
  name?: string;
  mbid?: string;
  match?: string | number;
  playcount?: string | number;
  url?: string;
  artist?: { name?: string; mbid?: string } | string;
};

type LastFmSimilarTracksResponse = {
  similartracks?: {
    track?: LastFmSimilarTrackNode | LastFmSimilarTrackNode[];
  };
  error?: number;
  message?: string;
};

type LastFmTagTrackNode = {
  name?: string;
  playcount?: string | number;
  listeners?: string | number;
  artist?: { name?: string } | string;
  ['@attr']?: { rank?: string | number };
};

type LastFmArtistTopTracksResponse = {
  toptracks?: {
    track?: LastFmTagTrackNode | LastFmTagTrackNode[];
  };
  error?: number;
  message?: string;
};

type LastFmTagTopTracksResponse = {
  tracks?: {
    track?: LastFmTagTrackNode | LastFmTagTrackNode[];
  };
  error?: number;
  message?: string;
};

type LastFmTagTopArtistsResponse = {
  topartists?: {
    artist?: LastFmArtistNode | LastFmArtistNode[];
  };
  error?: number;
  message?: string;
};

type LastFmTagNode = {
  name?: string;
  count?: string | number;
};

type LastFmArtistTopTagsResponse = {
  toptags?: {
    tag?: LastFmTagNode | LastFmTagNode[];
  };
  error?: number;
  message?: string;
};

type LastFmArtistLookup = {
  cacheId: string;
  params: Record<string, string | number>;
};

const DAY_MS = 24 * 60 * 60 * 1000;
/** Last.fm catalog drifts slowly; 7d keeps charts reasonably fresh (new hits). */
const LASTFM_CACHE_TTL_MS = 7 * DAY_MS;
/** Avoid locking in empty misses for a full week (title variants may help later). */
const LASTFM_EMPTY_CACHE_TTL_MS = 30 * 60 * 1000;
const LASTFM_MAX_LIMIT = 100;
const LASTFM_TAG_ARTISTS_MAX_LIMIT = 50;
const LASTFM_HTTP_TIMEOUT_MS = 12_000;
/**
 * One extra attempt for a timeout, dropped connection, or provider 5xx.
 * Authentication, subscription, and rate-limit failures are not retried.
 */
const LASTFM_MAX_ATTEMPTS = 2;
const LASTFM_RETRY_DELAY_MIN_MS = 250;
const LASTFM_RETRY_DELAY_SPREAD_MS = 500;
const LASTFM_USAGE_LOG_INTERVAL_MS = 60 * 60 * 1000;

@Injectable()
export class LastFmClient
  implements DiscoveryCatalogPort, OnModuleInit, OnModuleDestroy
{
  private usageLogTimer?: NodeJS.Timeout;
  private cacheControl: string | null = null;
  private readonly logger = new Logger(LastFmClient.name);
  private readonly apiKey: string | null;
  private readonly enabled: boolean;
  private readonly http: AxiosInstance;

  constructor(
    config: ConfigService,
    private readonly cache: LastFmCache,
    private readonly budget: LastFmRequestBudget,
  ) {
    const key = config.get<string>('LASTFM_API_KEY')?.trim();
    this.apiKey = key || null;
    this.enabled = parseLastFmEnabled(config.get<string>(LASTFM_ENABLED));
    this.http = createOutboundHttp({
      baseURL: 'https://ws.audioscrobbler.com/2.0/',
      timeout: LASTFM_HTTP_TIMEOUT_MS,
      headers: {
        'User-Agent': 'Melofuse/1.0 (https://github.com/camilasabino/melofuse)',
      },
    });
  }

  onModuleInit(): void {
    this.usageLogTimer = setInterval(
      () => void this.logUsage(),
      LASTFM_USAGE_LOG_INTERVAL_MS,
    ).unref();
  }

  onModuleDestroy(): void {
    clearInterval(this.usageLogTimer);
  }

  async logUsage(): Promise<void> {
    const usage = await this.budget.takeUsage();
    this.logger.log(
      JSON.stringify({
        event: 'lastfm.usage',
        ...usage,
        ...(await this.cache.takeStats()),
        cacheControl: this.cacheControl,
      }),
    );
  }

  isConfigured(): boolean {
    return Boolean(this.apiKey);
  }

  assertAvailable(operation = 'availability'): void {
    if (!this.enabled) {
      throw new DiscoveryProviderError({
        operation,
        httpStatus: null,
        lastFmErrorCode: null,
        category: 'disabled',
        retryable: false,
      });
    }
  }

  async getSimilarArtists(
    artistName: string,
    limit = 40,
  ): Promise<SimilarArtistCandidate[]> {
    this.assertAvailable('artist.getSimilar');
    if (!this.apiKey) {
      throw new Error('LASTFM_API_KEY is not configured');
    }

    const name = artistName.trim();
    if (!name) {
      return [];
    }

    const safeLimit = Math.min(Math.max(limit, 1), LASTFM_MAX_LIMIT);
    const cacheKey = lastFmCacheKey(
      'similar-v3',
      `${name.toLowerCase()}|${safeLimit}`,
    );

    return this.withCache(
      cacheKey,
      async () => {
        let artists: SimilarArtistCandidate[] = [];
        let usedVariant = name;

        for (const variant of artistNameVariants(name)) {
          artists = await this.fetchSimilarArtistsOnce(variant, safeLimit);
          if (artists.length > 0) {
            usedVariant = variant;
            break;
          }
        }

        this.logger.debug(
          `Last.fm similar${usedVariant !== name ? ' via a name variant' : ''}: ${artists.length} artist(s)`,
        );

        return artists;
      },
      (artists) =>
        artists.length > 0 ? LASTFM_CACHE_TTL_MS : LASTFM_EMPTY_CACHE_TTL_MS,
    );
  }

  private async fetchSimilarArtistsOnce(
    artist: string,
    limit: number,
  ): Promise<SimilarArtistCandidate[]> {
    const data = await this.read<LastFmSimilarResponse>('artist.getSimilar', {
      method: 'artist.getSimilar',
      artist: encodeLastFmParam(artist),
      autocorrect: 1,
      limit,
      api_key: this.apiKey,
      format: 'json',
    });

    // Artist not found — try the next name variant.
    if (typeof data.error === 'number') {
      return [];
    }

    return normalizeArtistList(data.similarartists?.artist)
      .map(mapSimilarArtist)
      .filter((item): item is SimilarArtistCandidate => Boolean(item));
  }

  async getSimilarTracks(
    artistName: string,
    trackName: string,
    limit = 50,
  ): Promise<SimilarTrackCandidate[]> {
    this.assertAvailable('track.getSimilar');
    if (!this.apiKey) {
      throw new Error('LASTFM_API_KEY is not configured');
    }

    const artist = artistName.trim();
    const track = trackName.trim();
    if (!artist || !track) {
      return [];
    }

    const safeLimit = Math.min(Math.max(limit, 1), LASTFM_MAX_LIMIT);
    // Versioned because query-variant rules affect the recommendation set.
    const cacheKey = lastFmCacheKey(
      'similar-tracks-v4',
      `${artist.toLowerCase()}|${track.toLowerCase()}|${safeLimit}`,
    );
    const cached = await this.cache.getJson<SimilarTrackCandidate[]>(cacheKey);
    recordCacheLookup('lastfm', cached);
    if (cached !== null && cached !== undefined) {
      return cached;
    }

    const loaded = await this.loadSimilarTrackVariants(
      artist,
      track,
      safeLimit,
    );
    // A later variant failure must not freeze a short list for a week.
    const ttl =
      loaded.tracks.length > 0 && !loaded.degraded
        ? LASTFM_CACHE_TTL_MS
        : LASTFM_EMPTY_CACHE_TTL_MS;
    await this.cache.setJson(cacheKey, loaded.tracks, ttl);
    this.logger.debug(
      `Last.fm similar tracks${loaded.usedVariant ? ' via a name variant' : ''}: ${loaded.tracks.length}`,
    );
    return loaded.tracks;
  }

  private async fetchSimilarTracksOnce(
    artist: string,
    track: string,
    limit: number,
  ): Promise<SimilarTrackCandidate[]> {
    const data = await this.read<LastFmSimilarTracksResponse>(
      'track.getSimilar',
      {
        method: 'track.getSimilar',
        artist: encodeLastFmParam(artist),
        track: encodeLastFmParam(track),
        autocorrect: 1,
        limit,
        api_key: this.apiKey,
        format: 'json',
      },
    );

    // Track not found — try the next title variant.
    if (typeof data.error === 'number') {
      return [];
    }

    return normalizeSimilarTrackList(data.similartracks?.track)
      .map(mapSimilarTrack)
      .filter((item): item is SimilarTrackCandidate => Boolean(item));
  }

  /**
   * Last.fm tags are used because Spotify search does not expose reliable
   * genre membership for artists.
   */
  async getTopArtistsForTag(
    tag: string,
    limit = 20,
    page = 1,
  ): Promise<SimilarArtistCandidate[]> {
    this.assertAvailable('tag.getTopArtists');
    if (!this.apiKey) {
      throw new Error('LASTFM_API_KEY is not configured');
    }

    const name = tag.trim().toLowerCase();
    if (!name) {
      return [];
    }

    const safeLimit = Math.min(
      Math.max(limit, 1),
      LASTFM_TAG_ARTISTS_MAX_LIMIT,
    );
    const safePage = Math.max(1, Math.floor(page));
    const cacheKey = lastFmCacheKey(
      'tag-artists',
      safePage === 1
        ? `${name}|${safeLimit}`
        : `${name}|${safeLimit}|p${safePage}`,
    );

    return this.withCache(
      cacheKey,
      async () => {
        const data = await this.read<LastFmTagTopArtistsResponse>(
          'tag.getTopArtists',
          {
            method: 'tag.getTopArtists',
            tag: name,
            limit: safeLimit,
            page: safePage,
            api_key: this.apiKey,
            format: 'json',
          },
        );

        const artists = normalizeArtistList(data.topartists?.artist)
          .map(mapSimilarArtist)
          .filter((artist): artist is SimilarArtistCandidate =>
            Boolean(artist),
          );

        this.logger.debug(`Last.fm tag: ${artists.length} artist(s)`);
        return artists;
      },
      () => LASTFM_CACHE_TTL_MS,
    );
  }

  /**
   * Top tracks for a Last.fm tag (community chart). Prefer this over
   * artist-fanout for genre mixes — one cached call, then Spotify resolve.
   */
  async getTopTracksForTag(
    tag: string,
    limit = 100,
    page = 1,
  ): Promise<CatalogTrackCandidate[]> {
    this.assertAvailable('tag.getTopTracks');
    if (!this.apiKey) {
      throw new Error('LASTFM_API_KEY is not configured');
    }

    const name = tag.trim().toLowerCase();
    if (!name) {
      return [];
    }

    const safeLimit = Math.min(Math.max(limit, 1), LASTFM_MAX_LIMIT);
    const safePage = Math.max(1, Math.floor(page));
    const cacheKey = lastFmCacheKey(
      'tag-tracks',
      `${name}|${safeLimit}|p${safePage}`,
    );

    return this.withCache(
      cacheKey,
      async () => {
        const data = await this.read<LastFmTagTopTracksResponse>(
          'tag.getTopTracks',
          {
            method: 'tag.getTopTracks',
            tag: name,
            limit: safeLimit,
            page: safePage,
            api_key: this.apiKey,
            format: 'json',
          },
        );

        const tracks = normalizeTagTrackList(data.tracks?.track)
          .map((node) => mapTagTrack(node))
          .filter((track): track is CatalogTrackCandidate => Boolean(track));

        this.logger.debug(`Last.fm tag tracks p${safePage}: ${tracks.length}`);
        return tracks;
      },
      () => LASTFM_CACHE_TTL_MS,
    );
  }

  /**
   * Artist chart on Last.fm (playcount-ranked). Windowing this list is how we
   * get real deep cuts without relying on thin Spotify search pages.
   */
  async getTopTracksForArtist(
    artist: DiscoveryArtistIdentity,
    limit = 50,
  ): Promise<CatalogTrackCandidate[]> {
    this.assertAvailable('artist.getTopTracks');
    if (!this.apiKey) {
      throw new Error('LASTFM_API_KEY is not configured');
    }

    const lookup = artistLookup(artist);
    if (!lookup) {
      return [];
    }

    const name = artist.name.trim();
    const safeLimit = Math.min(Math.max(limit, 1), LASTFM_MAX_LIMIT);
    const cacheKey = lastFmCacheKey(
      'artist-tracks',
      `${lookup.cacheId}|${safeLimit}`,
    );

    return this.withCache(
      cacheKey,
      async () => {
        const data = await this.read<LastFmArtistTopTracksResponse>(
          'artist.getTopTracks',
          {
            method: 'artist.getTopTracks',
            ...lookup.params,
            limit: safeLimit,
            api_key: this.apiKey,
            format: 'json',
          },
        );

        if (typeof data.error === 'number') {
          return [];
        }

        const tracks = normalizeTagTrackList(data.toptracks?.track)
          .map((node, index) => mapTagTrack(node, name, index + 1))
          .filter((track): track is CatalogTrackCandidate => Boolean(track));

        this.logger.debug(`Last.fm artist tracks: ${tracks.length} track(s)`);
        return tracks;
      },
      (tracks) =>
        tracks.length > 0 ? LASTFM_CACHE_TTL_MS : LASTFM_EMPTY_CACHE_TTL_MS,
    );
  }

  async getTopTagsForArtist(
    artist: DiscoveryArtistIdentity,
  ): Promise<ArtistTagCandidate[]> {
    this.assertAvailable('artist.getTopTags');
    if (!this.apiKey) {
      throw new Error('LASTFM_API_KEY is not configured');
    }

    const lookup = artistLookup(artist);
    if (!lookup) {
      return [];
    }

    const cacheKey = lastFmCacheKey('artist-tags', lookup.cacheId);

    return this.withCache(
      cacheKey,
      async () => {
        const data = await this.read<LastFmArtistTopTagsResponse>(
          'artist.getTopTags',
          {
            method: 'artist.getTopTags',
            ...lookup.params,
            api_key: this.apiKey,
            format: 'json',
          },
        );

        if (typeof data.error === 'number') {
          return [];
        }

        const tags = normalizeTagList(data.toptags?.tag)
          .map(mapArtistTag)
          .filter((tag): tag is ArtistTagCandidate => Boolean(tag));

        this.logger.debug(`Last.fm artist tags: ${tags.length} tag(s)`);
        return tags;
      },
      (tags) =>
        tags.length > 0 ? LASTFM_CACHE_TTL_MS : LASTFM_EMPTY_CACHE_TTL_MS,
    );
  }

  private async withCache<T>(
    cacheKey: string,
    load: () => Promise<T>,
    ttlMs: (value: T) => number,
  ): Promise<T> {
    const cached = await this.cache.getJson<T>(cacheKey);
    recordCacheLookup('lastfm', cached);
    if (cached !== null && cached !== undefined) {
      return cached;
    }
    const value = await load();
    await this.cache.setJson(cacheKey, value, ttlMs(value));
    return value;
  }

  private async loadSimilarTrackVariants(
    artist: string,
    track: string,
    limit: number,
  ): Promise<{
    tracks: SimilarTrackCandidate[];
    degraded: boolean;
    usedVariant: boolean;
  }> {
    let best: SimilarTrackCandidate[] = [];
    let usedVariant = false;
    let failure: DiscoveryProviderError | null = null;

    for (const variant of buildSimilarTrackQueryVariants(artist, track)) {
      try {
        const tracks = await this.fetchSimilarTracksOnce(
          variant.artist,
          variant.track,
          limit,
        );
        if (tracks.length > best.length) {
          best = tracks;
          usedVariant = true;
        }
        if (best.length >= limit) {
          break;
        }
      } catch (error) {
        if (
          !(error instanceof DiscoveryProviderError) ||
          isDiscoveryHalt(error)
        ) {
          throw error;
        }
        failure = error;
        break;
      }
    }

    if (best.length === 0 && failure) {
      throw failure;
    }

    return { tracks: best, degraded: failure !== null, usedVariant };
  }

  private async read<T extends { error?: number }>(
    operation: string,
    params: Record<string, string | number | null>,
  ): Promise<T> {
    for (let attempt = 1; ; attempt += 1) {
      const admission = await this.budget.acquire();
      if (!admission.admitted) {
        throw this.refusal(operation, admission);
      }
      recordProviderRequest('lastfm');
      const answer = await this.attempt<T>(operation, params);
      if ('data' in answer) {
        await this.budget.succeeded();
        return answer.data;
      }

      const failure = await this.settle(answer.failure, answer.retryAfterMs);
      recordProviderError('lastfm', failure.category);
      const retrying =
        failure.retryable &&
        attempt < LASTFM_MAX_ATTEMPTS &&
        !isGenerationCancelled();
      if (retrying) {
        recordProviderRetry('lastfm');
      }
      this.logFailure(
        failure,
        retrying ? 'lastfm_request_retry' : 'lastfm_request_failed',
      );
      if (!retrying) {
        throwIfGenerationCancelled();
        throw failure;
      }
      await this.budget.pause(
        LASTFM_RETRY_DELAY_MIN_MS +
          Math.random() * LASTFM_RETRY_DELAY_SPREAD_MS,
      );
    }
  }

  private async attempt<T extends { error?: number }>(
    operation: string,
    params: Record<string, string | number | null>,
  ): Promise<
    | { data: T }
    | { failure: DiscoveryProviderError; retryAfterMs: number | null }
  > {
    try {
      const response = await holdUntilSettled(this.http.get<T>('', { params }));
      const status =
        typeof response.status === 'number' ? response.status : 200;
      this.rememberCacheControl(response.headers);
      const decision = decideLastFmBody(operation, status, response.data);
      if (decision.kind !== 'failure') {
        return { data: response.data };
      }
      return {
        failure: decision.error,
        retryAfterMs: retryAfterMs(response.headers, Date.now()),
      };
    } catch (error) {
      return {
        failure:
          error instanceof DiscoveryProviderError
            ? error
            : classifyLastFmTransport(operation, error),
        retryAfterMs: isAxiosError(error)
          ? retryAfterMs(error.response?.headers, Date.now())
          : null,
      };
    }
  }

  /** Feeds a provider failure back into the shared budget. */
  private async settle(
    failure: DiscoveryProviderError,
    providerWaitMs: number | null,
  ): Promise<DiscoveryProviderError> {
    if (failure.category === 'rate_limited') {
      const retryAfterSeconds = await this.budget.rateLimited(providerWaitMs);
      return new DiscoveryProviderError({
        ...failure.toLogFields(),
        retryAfterSeconds,
      });
    }
    if (
      failure.category === 'credentials_rejected' ||
      failure.category === 'access_denied'
    ) {
      if (await this.budget.accessRefused(failure.category)) {
        this.logger.error(
          JSON.stringify({
            event: `lastfm_${failure.category}`,
            ...failure.toLogFields(),
          }),
        );
      }
    } else if (failure.retryable) {
      await this.budget.transientFailure();
    }
    return failure;
  }

  private refusal(
    operation: string,
    admission: Extract<LastFmAdmission, { admitted: false }>,
  ): DiscoveryProviderError {
    recordProviderError('lastfm', admission.reason);
    return new DiscoveryProviderError({
      operation,
      httpStatus: null,
      lastFmErrorCode: null,
      category: admission.category,
      retryable: false,
      retryAfterSeconds: admission.retryAfterSeconds,
    });
  }

  private rememberCacheControl(headers: unknown): void {
    const value = (headers as Record<string, unknown> | undefined)?.[
      'cache-control'
    ];
    if (typeof value === 'string') {
      this.cacheControl = value;
    }
  }

  private logFailure(
    error: DiscoveryProviderError,
    event: 'lastfm_request_retry' | 'lastfm_request_failed',
  ): void {
    this.logger.warn(
      JSON.stringify({
        event,
        ...error.toLogFields(),
        requestId: currentRequestId(),
      }),
    );
  }
}

function artistLookup(
  artist: DiscoveryArtistIdentity,
): LastFmArtistLookup | null {
  const mbid = artist.mbid?.trim();
  if (mbid) {
    return { cacheId: `mbid:${mbid.toLowerCase()}`, params: { mbid } };
  }

  const name = artist.name.trim();
  if (!name) {
    return null;
  }
  return {
    cacheId: `name:${name.toLowerCase()}`,
    params: { artist: encodeLastFmParam(name), autocorrect: 1 },
  };
}

function normalizeArtistList(
  value: LastFmArtistNode | LastFmArtistNode[] | undefined,
): LastFmArtistNode[] {
  if (!value) {
    return [];
  }
  return Array.isArray(value) ? value : [value];
}

function normalizeTagTrackList(
  value: LastFmTagTrackNode | LastFmTagTrackNode[] | undefined,
): LastFmTagTrackNode[] {
  if (!value) {
    return [];
  }
  return Array.isArray(value) ? value : [value];
}

function normalizeTagList(
  value: LastFmTagNode | LastFmTagNode[] | undefined,
): LastFmTagNode[] {
  if (!value) {
    return [];
  }
  return Array.isArray(value) ? value : [value];
}

function normalizeSimilarTrackList(
  value: LastFmSimilarTrackNode | LastFmSimilarTrackNode[] | undefined,
): LastFmSimilarTrackNode[] {
  if (!value) {
    return [];
  }
  return Array.isArray(value) ? value : [value];
}

function coerceFiniteNumber(value: unknown): number | undefined {
  if (typeof value === 'number') {
    return value;
  }
  if (typeof value === 'string') {
    return Number(value);
  }
  return undefined;
}

function parsePlaycount(value: unknown): number | undefined {
  if (typeof value === 'number') {
    return Number.isFinite(value) && value >= 0 ? value : undefined;
  }
  if (typeof value === 'string' && /^\d+$/.test(value.trim())) {
    return Number(value.trim());
  }
  return undefined;
}

function mapSimilarArtist(
  node: LastFmArtistNode,
): SimilarArtistCandidate | null {
  const name = node.name?.trim();
  if (!name) {
    return null;
  }
  const match = coerceFiniteNumber(node.match);
  return {
    name,
    mbid: node.mbid?.trim() || undefined,
    match: Number.isFinite(match) ? match : undefined,
    url: node.url?.trim() || undefined,
  };
}

function mapArtistTag(node: LastFmTagNode): ArtistTagCandidate | null {
  const name = node.name?.trim();
  if (!name) {
    return null;
  }
  return { name, count: parsePlaycount(node.count) ?? 0 };
}

function mapSimilarTrack(
  node: LastFmSimilarTrackNode,
): SimilarTrackCandidate | null {
  const name = node.name?.trim();
  if (!name) {
    return null;
  }
  const artistRaw = node.artist;
  const artistName =
    typeof artistRaw === 'string' ? artistRaw.trim() : artistRaw?.name?.trim();
  if (!artistName) {
    return null;
  }
  const match = coerceFiniteNumber(node.match);
  const playcount = parsePlaycount(node.playcount);
  return {
    name,
    artistName,
    mbid: node.mbid?.trim() || undefined,
    match: Number.isFinite(match) ? match : undefined,
    playcount,
    url: node.url?.trim() || undefined,
  };
}

function mapTagTrack(
  node: LastFmTagTrackNode,
  fallbackArtist?: string,
  fallbackRank?: number,
): CatalogTrackCandidate | null {
  const trackName = node.name?.trim();
  if (!trackName) {
    return null;
  }
  const artistRaw = node.artist;
  const artistName =
    (typeof artistRaw === 'string'
      ? artistRaw.trim()
      : artistRaw?.name?.trim()) || fallbackArtist?.trim();
  if (!artistName) {
    return null;
  }

  const playcount = coerceFiniteNumber(node.playcount);
  const rank = coerceFiniteNumber(node['@attr']?.rank ?? fallbackRank);

  return {
    artistName,
    trackName,
    playcount: Number.isFinite(playcount) ? playcount : undefined,
    rank: Number.isFinite(rank) ? rank : undefined,
  };
}
