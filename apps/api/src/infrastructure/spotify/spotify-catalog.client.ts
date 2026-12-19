import { Logger } from '@nestjs/common';
import axios, { type AxiosRequestConfig } from 'axios';
import {
  recordCacheLookup,
  recordCachedSource,
  recordProviderError,
  recordProviderRetry,
  recordResolution,
  type TrackResolutionOutcome,
  startSpotifyCall,
} from '@/application/services/generation-metrics';
import { Artist } from '@/domain/artist/artist.entity';
import { CatalogUnavailableError } from '@/domain/errors/catalog-unavailable.error';
import { InvalidProviderResponseError } from '@/domain/errors/invalid-provider-response.error';
import {
  isFatalCatalogError,
  isSpotifyQuotaError,
} from '@/domain/genre/catalog-resolve';
import {
  CATALOG_MATCH_SEARCH_LIMIT,
  type CatalogProviderPort,
  type ResolveTrackOptions,
  type SearchTracksOptions,
} from '@/domain/repositories/catalog-provider.port';
import { readExplicit } from '@/domain/track/track-explicit';
import { readTrackPopularity } from '@/domain/track/track-popularity';
import { Track } from '@/domain/track/track.entity';
import { ArtistId } from '@/domain/value-objects/artist-id.vo';
import { TrackId } from '@/domain/value-objects/track-id.vo';
import { RedisCacheService } from '@/infrastructure/cache/redis-cache.service';
import { throwIfGenerationCancelled } from '@/application/services/generation-cancellation';
import { matchResolvedTrack, type TrackMissCause } from './pick-resolved-track';
import { SpotifyApiClient } from './spotify-api.client';
import { throwIfSpotifyQuotaBlocked } from './spotify-quota-guard';
import { isSpotifyQuotaBlocked } from './spotify-rate-limit';
import {
  isSpotifyArtist,
  isSpotifyTrack,
  readRecordingCredits,
  readSearchPage,
  type SearchPage,
  type SpotifyArtist,
  type SpotifyTrack,
} from './spotify-catalog-payload';
import { readSpotifyRelease } from './spotify-track-release';
import {
  hydrateTrack,
  serializeTrack,
  type CachedTrack,
} from './spotify-track-cache';
import { InFlightRequests } from './in-flight-requests';

export interface CatalogTokenSource {
  getAccessToken(): Promise<string>;
  invalidate(token: string): void;
}

type CachedArtist = {
  id: string;
  name: string;
  imageUrl?: string;
  externalUrl?: string;
};

const SEARCH_CACHE_TTL_MS = 5 * 60 * 1000;
const ARTIST_SEARCH_CACHE_TTL_MS = 30 * 60 * 1000;
const ARTIST_CACHE_TTL_MS = 30 * 60 * 1000;
const RESOLVE_CACHE_TTL_MS = 30 * 60 * 1000;
const TRACK_CACHE_TTL_MS = 30 * 60 * 1000;
const SEARCH_TRACKS_CACHE_NAMESPACE = 'search-tracks-v2';
const RESOLVE_TRACK_CACHE_NAMESPACE = 'resolve-track-v6';

type CachedResolution = { track: CachedTrack | null };

export class SpotifyCatalogClient implements CatalogProviderPort {
  private readonly logger = new Logger(SpotifyCatalogClient.name);

  constructor(
    private readonly api: SpotifyApiClient,
    private readonly tokens: CatalogTokenSource,
    private readonly market: string,
    private readonly cache?: RedisCacheService,
    private readonly inFlight = new InFlightRequests(),
  ) {}

  async searchArtists(query: string, limit = 10): Promise<Artist[]> {
    const safeLimit = Math.min(Math.max(limit, 1), 10);
    const key = this.cacheKey('search-artists', query, safeLimit);
    const cached = await this.cache?.getJson<CachedArtist[]>(key);
    recordCacheLookup('spotify', cached, 'searchArtists');
    if (cached) {
      return cached.map(hydrateArtist);
    }

    const data = await startSpotifyCall('searchArtists').run(() =>
      this.request<{
        artists?: { items?: unknown };
      }>('searchArtists', {
        method: 'GET',
        url: '/search',
        params: {
          q: query,
          type: 'artist',
          limit: safeLimit,
          ...this.marketParam(),
        },
      }),
    );

    const page = this.readSearchResults(
      'searchArtists',
      data?.artists?.items,
      isSpotifyArtist,
    );
    const artists = page.readable.map(mapArtist);
    // A discarded item may be a homonym, so a partial page keeps the short TTL.
    const ttlMs =
      page.unreadable.length > 0
        ? SEARCH_CACHE_TTL_MS
        : ARTIST_SEARCH_CACHE_TTL_MS;
    await Promise.all([
      this.cache?.setJson(key, artists.map(serializeArtist), ttlMs),
      ...artists.map((artist) => this.cacheArtist(artist)),
    ]);
    return artists;
  }

  async searchTracks(
    query: string,
    options: SearchTracksOptions = {},
  ): Promise<Track[]> {
    const safeLimit = Math.min(Math.max(options.limit ?? 10, 1), 10);
    const offset = Math.max(options.offset ?? 0, 0);
    const key = this.cacheKey(
      SEARCH_TRACKS_CACHE_NAMESPACE,
      query,
      safeLimit,
      offset,
    );
    const cached = await this.cache?.getJson<CachedTrack[]>(key);
    recordCacheLookup('spotify', cached, 'searchTracks');
    if (cached) {
      recordCachedSource({ tracks: cached.map((track) => track.id) });
      return cached.map(hydrateTrack);
    }

    const call = startSpotifyCall('searchTracks');
    const data = await call.run(() =>
      this.request<{
        tracks?: { items?: unknown };
      }>('searchTracks', {
        method: 'GET',
        url: '/search',
        params: {
          q: query,
          type: 'track',
          limit: safeLimit,
          offset,
          ...this.marketParam(),
        },
      }),
    );

    const tracks = this.readSearchResults(
      'searchTracks',
      data?.tracks?.items,
      isSpotifyTrack,
    ).readable.map((item) => mapTrack(item));
    call.addSource({ tracks: tracks.map((track) => track.id.getValue()) });
    await this.cache?.setJson(
      key,
      tracks.map(serializeTrack),
      SEARCH_CACHE_TTL_MS,
    );
    return tracks;
  }

  async resolveTrack(
    artistName: string,
    trackName: string,
    options: ResolveTrackOptions = {},
  ): Promise<Track | null> {
    const artist = artistName.trim();
    const title = trackName.trim();
    if (!artist || !title) {
      return null;
    }
    const expectedArtistId = options.artistId?.trim() || undefined;
    const key = `${this.cacheKey(
      RESOLVE_TRACK_CACHE_NAMESPACE,
      `${artist}\u0000${title}`,
    )}${expectedArtistId ?? ''}`;
    const cached = await this.cache?.getJson<CachedResolution>(key);
    recordCacheLookup('spotify', cached, 'resolveTrack');
    if (cached) {
      recordCachedSource({ tracks: cached.track ? [cached.track.id] : [] });
      return cached.track ? hydrateTrack(cached.track) : null;
    }

    try {
      const call = startSpotifyCall('resolveTrack');
      const data = await call.run(() =>
        this.request<{
          tracks?: { items?: unknown };
        }>('resolveTrack', {
          method: 'GET',
          url: '/search',
          params: {
            q: `track:"${title}" artist:"${artist}"`,
            type: 'track',
            limit: CATALOG_MATCH_SEARCH_LIMIT,
            offset: 0,
            ...this.marketParam(),
          },
        }),
      );

      const page = this.readSearchResults(
        'resolveTrack',
        data?.tracks?.items,
        isSpotifyTrack,
      );

      const scoped = expectedArtistId
        ? page.readable.filter((item) =>
            item.artists.some((a) => a.id === expectedArtistId),
          )
        : page.readable;

      const tracks = scoped.map((item) => {
        const credited =
          (expectedArtistId
            ? item.artists.find((a) => a.id === expectedArtistId)
            : undefined) ?? item.artists[0];
        return mapTrack(item, {
          id: credited.id,
          name: credited.name ?? artist,
        });
      });

      const { track: picked, miss } = matchResolvedTrack(
        tracks,
        artist,
        title,
        {
          requireArtistNameMatch: !expectedArtistId,
          unreadableRecordings: page.unreadable.flatMap(readRecordingCredits),
        },
      );
      recordResolution(
        'track',
        miss
          ? resolveMissCause(miss, {
              readable: page.readable.length,
              unreadable: page.unreadable.length,
              scoped: scoped.length,
            })
          : 'resolved',
      );
      if (picked) {
        call.addSource({ tracks: [picked.id.getValue()] });
      }
      // An unreadable item may have been the match, so a miss proves nothing.
      if (picked || page.unreadable.length === 0) {
        await this.cacheResolution(key, picked);
      }
      return picked;
    } catch (error) {
      if (isFatalCatalogError(error)) {
        throw error;
      }
      recordResolution('track', 'provider_error');
      this.logger.warn(`resolveTrack failed: ${errorMessage(error)}`);
      return null;
    }
  }

  async getArtistsByIds(ids: string[]): Promise<Artist[]> {
    if (ids.length === 0) {
      return [];
    }
    const byId = new Map<string, Artist>();
    const missing: string[] = [];

    for (const id of ids) {
      const cached = await this.getCachedArtist(id);
      if (cached) {
        byId.set(id, cached);
      } else {
        missing.push(id);
      }
    }

    for (const id of missing) {
      byId.set(
        id,
        await this.inFlight.share(`spotify:artist:${id}`, () =>
          this.fetchArtist(id),
        ),
      );
    }

    return ids.map((id) => byId.get(id)).filter((a): a is Artist => Boolean(a));
  }

  async getTracksByIds(ids: string[]): Promise<Track[]> {
    if (ids.length === 0) {
      return [];
    }
    const byId = new Map<string, Track>();
    const missing: string[] = [];

    for (const id of ids) {
      const cached = await this.getCachedTrack(id);
      if (cached) {
        byId.set(id, cached);
      } else if (!missing.includes(id)) {
        missing.push(id);
      }
    }

    for (const id of missing) {
      if (byId.has(id)) {
        continue;
      }
      byId.set(
        id,
        await this.inFlight.share(this.trackCacheKey(id), () =>
          this.fetchTrack(id),
        ),
      );
    }

    return ids
      .map((id) => byId.get(id))
      .filter((track): track is Track => Boolean(track));
  }

  private async fetchArtist(id: string): Promise<Artist> {
    const call = startSpotifyCall('getArtist');
    const data = await call.run(() =>
      this.request<unknown>('getArtist', {
        method: 'GET',
        url: `/artists/${id}`,
      }),
    );
    if (!isSpotifyArtist(data)) {
      throw new InvalidProviderResponseError('getArtist');
    }
    const artist = mapArtist(data);
    call.addSource({ artists: [artist.id.getValue()] });
    await this.cacheArtist(artist);
    return artist;
  }

  private async fetchTrack(id: string): Promise<Track> {
    const call = startSpotifyCall('getTrack');
    const data = await call.run(() =>
      this.request<unknown>('getTrack', {
        method: 'GET',
        url: `/tracks/${id}`,
        params: this.marketParam(),
      }),
    );
    if (!isSpotifyTrack(data)) {
      throw new InvalidProviderResponseError('getTrack');
    }
    const track = mapTrack(data);
    call.addSource({ tracks: [track.id.getValue()] });
    await this.cacheTrack(track);
    return track;
  }

  private readSearchResults<T>(
    operation: string,
    items: unknown,
    isReadable: (item: unknown) => item is T,
  ): SearchPage<T> {
    const page = readSearchPage(items, isReadable);
    if (!page || (page.readable.length === 0 && page.unreadable.length > 0)) {
      throw new CatalogUnavailableError({
        cause: new InvalidProviderResponseError(operation),
      });
    }

    this.warnUnreadable(operation, page.unreadable.length);
    return page;
  }

  private warnUnreadable(operation: string, count: number): void {
    if (count > 0) {
      this.logger.warn(
        JSON.stringify({ event: 'spotify_items_discarded', operation, count }),
      );
    }
  }

  private cacheKey(
    namespace: string,
    query: string,
    ...parts: number[]
  ): string {
    const normalized = query.trim().toLowerCase();
    return `spotify:${namespace}:${this.market}:${encodeURIComponent(
      normalized,
    )}:${parts.join(':')}`;
  }

  private marketParam(): { market: string } {
    return { market: this.market };
  }

  private async request<T>(
    operation: string,
    config: AxiosRequestConfig,
  ): Promise<T> {
    throwIfGenerationCancelled();
    const token = await this.acquireToken();
    try {
      return (await this.api.raw<T>(token, config)).data;
    } catch (error) {
      if (!this.api.isStatus(error, 401)) {
        throw this.toCatalogError(operation, error);
      }
      this.tokens.invalidate(token);
    }

    throwIfGenerationCancelled();
    recordProviderRetry('spotify');
    const retryToken = await this.acquireToken();
    try {
      return (await this.api.raw<T>(retryToken, config)).data;
    } catch (error) {
      if (this.api.isStatus(error, 401)) {
        this.tokens.invalidate(retryToken);
        throw new CatalogUnavailableError({
          cause: this.api.toSpotifyError(operation, error),
        });
      }
      throw this.toCatalogError(operation, error);
    }
  }

  private async acquireToken(): Promise<string> {
    if (isSpotifyQuotaBlocked()) {
      recordProviderError('spotify', 'local_cooldown');
      throwIfSpotifyQuotaBlocked();
    }

    try {
      return await this.tokens.getAccessToken();
    } catch (error) {
      if (isSpotifyQuotaError(error)) {
        throw error;
      }
      throw new CatalogUnavailableError({ cause: error });
    }
  }

  private toCatalogError(operation: string, error: unknown): Error {
    const converted = this.api.toSpotifyError(operation, error);
    if (isSpotifyQuotaError(converted) || !isProviderUnavailable(error)) {
      return converted;
    }
    return new CatalogUnavailableError({ cause: converted });
  }

  private getCachedArtist(id: string): Promise<Artist | null> {
    if (!this.cache) {
      return Promise.resolve(null);
    }
    return this.cache
      .getJson<CachedArtist>(`spotify:artist:${id}`)
      .then((artist) => {
        recordCacheLookup('spotify', artist, 'getArtist');
        if (artist) {
          recordCachedSource({ artists: [artist.id] });
        }
        return artist ? hydrateArtist(artist) : null;
      });
  }

  private getCachedTrack(id: string): Promise<Track | null> {
    if (!this.cache) {
      return Promise.resolve(null);
    }
    return this.cache
      .getJson<CachedTrack>(this.trackCacheKey(id))
      .then((track) => {
        recordCacheLookup('spotify', track, 'getTrack');
        if (track) {
          recordCachedSource({ tracks: [track.id] });
        }
        return track ? hydrateTrack(track) : null;
      });
  }

  private trackCacheKey(id: string): string {
    return `spotify:track:${this.market}:${id}`;
  }

  private async cacheResolution(
    key: string,
    track: Track | null,
  ): Promise<void> {
    await this.cache?.setJson(
      key,
      {
        track: track ? serializeTrack(track) : null,
      } satisfies CachedResolution,
      RESOLVE_CACHE_TTL_MS,
    );
  }

  private async cacheArtist(artist: Artist): Promise<void> {
    await this.cache?.setJson(
      `spotify:artist:${artist.id.getValue()}`,
      serializeArtist(artist),
      ARTIST_CACHE_TTL_MS,
    );
  }

  private async cacheTrack(track: Track): Promise<void> {
    await this.cache?.setJson(
      this.trackCacheKey(track.id.getValue()),
      serializeTrack(track),
      TRACK_CACHE_TTL_MS,
    );
  }
}

function resolveMissCause(
  miss: TrackMissCause,
  page: { readable: number; unreadable: number; scoped: number },
): TrackResolutionOutcome {
  if (page.readable === 0) {
    return page.unreadable > 0 ? 'unreadable_results' : miss;
  }
  return page.scoped === 0 ? 'artist_id_mismatch' : miss;
}

function mapArtist(item: SpotifyArtist): Artist {
  return Artist.create({
    id: ArtistId.create(item.id),
    name: item.name,
    imageUrl: item.images?.[0]?.url,
    externalUrl: item.external_urls?.spotify ?? undefined,
  });
}

function mapTrack(
  item: SpotifyTrack,
  preferredArtist?: { id: string; name: string },
): Track {
  const artist = preferredArtist ?? item.artists[0];
  return Track.create({
    id: TrackId.create(item.id),
    name: item.name,
    artistId: ArtistId.create(artist.id),
    artistName: artist.name,
    durationMs: item.duration_ms,
    popularity: readTrackPopularity(item.popularity),
    uri: item.uri,
    albumName: item.album?.name,
    albumImageUrl: item.album?.images?.[0]?.url,
    artists: item.artists,
    isrc: item.external_ids?.isrc ?? undefined,
    externalUrl: item.external_urls?.spotify ?? undefined,
    explicit: readExplicit(item.explicit),
    ...readSpotifyRelease(item.album),
  });
}

function serializeArtist(artist: Artist): CachedArtist {
  return {
    id: artist.id.getValue(),
    name: artist.name,
    imageUrl: artist.imageUrl,
    externalUrl: artist.externalUrl,
  };
}

function hydrateArtist(artist: CachedArtist): Artist {
  return Artist.create({
    id: ArtistId.create(artist.id),
    name: artist.name,
    imageUrl: artist.imageUrl,
    externalUrl: artist.externalUrl,
  });
}

function isProviderUnavailable(error: unknown): boolean {
  if (!axios.isAxiosError(error)) {
    return false;
  }
  const status = error.response?.status;
  return status === undefined || status === 403 || status >= 500;
}

function errorMessage(error: unknown): string {
  return error instanceof Error ? error.message : String(error);
}
