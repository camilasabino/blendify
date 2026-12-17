import {
  AxiosError,
  AxiosHeaders,
  type AxiosAdapter,
  type AxiosResponse,
  type InternalAxiosRequestConfig,
} from 'axios';
import type { SpotifyTokenService } from '@/infrastructure/auth/spotify-token.service';
import type { RedisCacheService } from '@/infrastructure/cache/redis-cache.service';
import * as outboundLogging from '@/infrastructure/http/outbound-http.logging';
import { SpotifyApiClient } from './spotify-api.client';
import {
  SpotifyCatalogClient,
  type CatalogTokenSource,
} from './spotify-catalog.client';
import * as rateLimit from './spotify-rate-limit';

export type FakeSpotifyArtist = { id: string; name: string };

export type FakeSpotifyTrack = {
  id: string;
  title: string;
  artistIds: string[];
  albumName?: string;
  releaseDate?: string;
  releaseDatePrecision?: 'day' | 'month' | 'year';
  explicit?: boolean;
  markets?: string[];
};

export type FakeSpotifyCatalogInput = {
  artists?: readonly FakeSpotifyArtist[];
  tracks?: readonly FakeSpotifyTrack[];
  reverseResults?: boolean;
  hiddenFromArtistSearch?: readonly string[];
  market?: string;
  // The production interceptor has process-wide state and a real 400 ms gap:
  // enabling it requires fake timers and a reset between tests.
  rateLimited?: boolean;
};

export type SimulatedSpotifyRequest = {
  path: string;
  params: Record<string, unknown>;
  label: string;
};

export type SimulatedSpotifyReply = {
  status?: number;
  headers?: Record<string, string>;
  body?: unknown;
};

type Rule = {
  matches: (request: SimulatedSpotifyRequest) => boolean;
  reply: SimulatedSpotifyReply;
  remaining: number;
};

const SEARCH_MAX_LIMIT = 10;
const API_BASE_URL = 'https://api.spotify.com/v1';
const DEFAULT_MARKET = 'GB';

let sequence = 0;

export function spotifyArtist(name: string): FakeSpotifyArtist {
  return { id: opaqueId('A'), name };
}

export function spotifyTrack(
  title: string,
  credits: readonly FakeSpotifyArtist[],
  extra: Omit<FakeSpotifyTrack, 'id' | 'title' | 'artistIds'> = {},
): FakeSpotifyTrack {
  return {
    ...extra,
    id: opaqueId('T'),
    title,
    artistIds: credits.map((artist) => artist.id),
  };
}

function opaqueId(kind: 'A' | 'T'): string {
  sequence += 1;
  const scrambled = ((sequence * 2_654_435_761) % 4_294_967_296).toString(36);
  return `${kind}${scrambled}x${sequence}`;
}

export function createFakeSpotifyCatalog(input: FakeSpotifyCatalogInput = {}) {
  const market = input.market ?? DEFAULT_MARKET;
  const artistsById = new Map<string, FakeSpotifyArtist>();
  const tracksById = new Map<string, FakeSpotifyTrack>();
  const hiddenFromArtistSearch = new Set(input.hiddenFromArtistSearch ?? []);
  const rules: Rule[] = [];
  const listingsByQuery = new Map<string, readonly FakeSpotifyTrack[]>();
  const listingsByArtist = new Map<string, readonly FakeSpotifyTrack[]>();
  const calls: SimulatedSpotifyRequest[] = [];
  const violations: string[] = [];
  const store = new Map<string, string>();
  let tokensIssued = 0;

  const addArtist = (artist: FakeSpotifyArtist): FakeSpotifyArtist => {
    const existing = artistsById.get(artist.id);
    if (existing && existing.name !== artist.name) {
      throw new Error(`Spotify artist id ${artist.id} is already in use`);
    }
    artistsById.set(artist.id, artist);
    return artist;
  };
  const addTrack = (track: FakeSpotifyTrack): FakeSpotifyTrack => {
    if (tracksById.has(track.id)) {
      throw new Error(`Spotify track id ${track.id} is already in use`);
    }
    for (const id of track.artistIds) {
      if (!artistsById.has(id)) {
        throw new Error(`Track ${track.id} credits unknown artist id ${id}`);
      }
    }
    tracksById.set(track.id, track);
    return track;
  };
  input.artists?.forEach(addArtist);
  input.tracks?.forEach(addTrack);

  const artistJson = (artist: FakeSpotifyArtist) => ({
    id: artist.id,
    name: artist.name,
    images: [],
    external_urls: { spotify: `https://open.spotify.com/artist/${artist.id}` },
  });
  const trackJson = (track: FakeSpotifyTrack) => ({
    id: track.id,
    name: track.title,
    duration_ms: 200_000,
    popularity: 50,
    ...(track.explicit === undefined ? {} : { explicit: track.explicit }),
    uri: `spotify:track:${track.id}`,
    external_urls: { spotify: `https://open.spotify.com/track/${track.id}` },
    artists: track.artistIds.map((id) => {
      const { name } = artistsById.get(id)!;
      return { id, name };
    }),
    album: {
      name: track.albumName ?? `${track.title} (single)`,
      images: [],
      ...(track.releaseDate
        ? {
            release_date: track.releaseDate,
            release_date_precision: track.releaseDatePrecision ?? 'day',
          }
        : {}),
    },
  });

  const ranked = <T>(items: readonly T[], score: (item: T) => number): T[] => {
    const scored = items
      .map((item) => ({ item, score: score(item) }))
      .filter((entry) => entry.score > 0);
    if (input.reverseResults) {
      scored.reverse();
    }
    return scored.sort((a, b) => b.score - a.score).map((entry) => entry.item);
  };

  const searchArtists = (query: string) =>
    ranked([...artistsById.values()], (artist) =>
      hiddenFromArtistSearch.has(artist.id) ? 0 : recall(query, artist.name),
    );

  const searchTracks = (query: string) => {
    const fields = parseTrackQuery(query);
    const inMarket = (track: FakeSpotifyTrack) =>
      !track.markets || track.markets.includes(market);
    const listing =
      listingsByQuery.get(query) ??
      (fields.artist !== undefined && fields.title === undefined
        ? listingsByArtist.get(fields.artist)
        : undefined);
    if (listing) {
      return listing.filter(inMarket);
    }

    const available = [...tracksById.values()].filter(
      (track) =>
        inMarket(track) &&
        (!fields.years || releasedWithin(track, fields.years)),
    );
    return ranked(available, (track) => {
      const names = track.artistIds.map((id) => artistsById.get(id)!.name);
      if (fields.free !== undefined) {
        return recall(fields.free, [track.title, ...names].join(' '));
      }
      const artistScore =
        fields.artist === undefined
          ? 1
          : Math.max(0, ...names.map((name) => recall(fields.artist!, name)));
      const titleScore =
        fields.title === undefined ? 1 : recall(fields.title, track.title);
      return artistScore > 0 && titleScore > 0 ? artistScore + titleScore : 0;
    });
  };

  const route = (request: SimulatedSpotifyRequest): SimulatedSpotifyReply => {
    const { path, params } = request;
    if (path === '/search') {
      const query = String(params.q);
      const limit = Number(params.limit);
      const offset = Number(params.offset ?? 0);
      const page = <T>(items: T[]) => items.slice(offset, offset + limit);
      return {
        body:
          params.type === 'artist'
            ? { artists: { items: page(searchArtists(query)).map(artistJson) } }
            : { tracks: { items: page(searchTracks(query)).map(trackJson) } },
      };
    }

    const [, kind, id] = path.split('/');
    const artist = kind === 'artists' ? artistsById.get(id) : undefined;
    const track = kind === 'tracks' ? tracksById.get(id) : undefined;
    if (artist) {
      return { body: artistJson(artist) };
    }
    if (track) {
      return { body: trackJson(track) };
    }
    return {
      status: 404,
      body: { error: { status: 404, message: 'Resource not found' } },
    };
  };

  const currentToken = () => `simulated-app-token-${tokensIssued}`;

  const contractViolation = (
    config: InternalAxiosRequestConfig,
    request: SimulatedSpotifyRequest,
  ): string | null => {
    const { path, params } = request;
    if (config.method?.toUpperCase() !== 'GET') {
      return `unexpected method ${config.method}`;
    }
    if (config.baseURL !== API_BASE_URL) {
      return `unexpected base URL ${config.baseURL}`;
    }
    if (config.headers.Authorization !== `Bearer ${currentToken()}`) {
      return 'request is not signed with the current catalog token';
    }
    if (path === '/search') {
      return searchViolation(params, market);
    }
    if (/^\/artists\/[^/]+$/.test(path)) {
      return null;
    }
    if (/^\/tracks\/[^/]+$/.test(path)) {
      return params.market === market
        ? null
        : `track lookup for market ${String(params.market)}, expected ${market}`;
    }
    return `unknown endpoint ${path}`;
  };

  const adapter: AxiosAdapter = (config) => {
    const params = { ...(config.params as Record<string, unknown>) };
    const path = config.url ?? '';
    const request = { path, params, label: requestLabel(path, params) };
    calls.push(request);

    const violation = contractViolation(config, request);
    if (violation) {
      violations.push(violation);
      return settle(config, {
        status: 403,
        body: { error: { status: 403, message: violation } },
      });
    }

    const rule = rules.find(
      (candidate) => candidate.remaining > 0 && candidate.matches(request),
    );
    if (rule) {
      rule.remaining -= 1;
      return settle(config, rule.reply);
    }
    return settle(config, route(request));
  };

  const getAccessToken = jest.fn(() => Promise.resolve(currentToken()));
  const tokens: CatalogTokenSource = {
    getAccessToken,
    invalidate: (token) => {
      if (token === currentToken()) {
        tokensIssued += 1;
      }
    },
  };

  const cache = {
    getJson: (key: string) => {
      const value = store.get(key);
      return Promise.resolve(
        value === undefined ? null : (JSON.parse(value) as unknown),
      );
    },
    setJson: (key: string, value: unknown) => {
      store.set(key, JSON.stringify(value));
      return Promise.resolve();
    },
  } as unknown as RedisCacheService;

  const api = buildApiClient(adapter, input.rateLimited === true);

  return {
    catalog: new SpotifyCatalogClient(api, tokens, market, cache),
    calls,
    violations,
    getAccessToken,
    get requests(): string[] {
      return calls.map((call) => call.label);
    },
    cacheKeys: () => [...store.keys()],
    clearCache: () => store.clear(),
    addArtist,
    addTrack,
    // Listings are answered verbatim, year filter included or not: a test
    // decides what Spotify returns, even results that ignore the query.
    listSearch: (query: string, tracks: readonly FakeSpotifyTrack[]) => {
      listingsByQuery.set(query, tracks);
    },
    listArtistSearch: (
      artistName: string,
      tracks: readonly FakeSpotifyTrack[],
    ) => {
      listingsByArtist.set(artistName, tracks);
    },
    artists: () => [...artistsById.values()],
    tracks: () => [...tracksById.values()],
    artistJson,
    trackJson,
    // The first matching rule with uses left answers instead of the catalog.
    on: (
      matches: string | ((request: SimulatedSpotifyRequest) => boolean),
      reply: SimulatedSpotifyReply,
      times = Number.POSITIVE_INFINITY,
    ) => {
      rules.push({
        matches:
          typeof matches === 'string'
            ? (request) => request.label === matches
            : matches,
        reply,
        remaining: times,
      });
    },
  };
}

export type FakeSpotifyCatalog = ReturnType<typeof createFakeSpotifyCatalog>;

function searchViolation(
  params: Record<string, unknown>,
  market: string,
): string | null {
  if (params.type !== 'artist' && params.type !== 'track') {
    return `unexpected search type ${String(params.type)}`;
  }
  if (typeof params.q !== 'string' || !params.q.trim()) {
    return 'search without a query';
  }
  const limit = params.limit;
  if (
    typeof limit !== 'number' ||
    !Number.isInteger(limit) ||
    limit < 1 ||
    limit > SEARCH_MAX_LIMIT
  ) {
    return `search limit out of range: ${String(limit)}`;
  }
  const offset = params.offset ?? 0;
  if (typeof offset !== 'number' || !Number.isInteger(offset) || offset < 0) {
    return `search offset out of range: ${JSON.stringify(params.offset)}`;
  }
  return params.market === market
    ? null
    : `search for market ${String(params.market)}, expected ${market}`;
}

function buildApiClient(
  adapter: AxiosAdapter,
  rateLimited: boolean,
): SpotifyApiClient {
  const logging = jest
    .spyOn(outboundLogging, 'attachOutboundHttpLogging')
    .mockImplementation(() => undefined);
  const limiter = rateLimited
    ? null
    : jest
        .spyOn(rateLimit, 'attachSpotifyRateLimit')
        .mockImplementation(() => undefined);
  try {
    return new SpotifyApiClient({} as SpotifyTokenService, {
      adapter,
      sleep: () => Promise.resolve(),
      random: () => 0,
    });
  } finally {
    logging.mockRestore();
    limiter?.mockRestore();
  }
}

function settle(
  config: InternalAxiosRequestConfig,
  reply: SimulatedSpotifyReply,
): Promise<AxiosResponse> {
  const status = reply.status ?? 200;
  const response: AxiosResponse = {
    data: reply.body === undefined ? '' : JSON.stringify(reply.body),
    status,
    statusText: String(status),
    headers: new AxiosHeaders(reply.headers ?? {}),
    config,
  };
  if (status >= 200 && status < 300) {
    return Promise.resolve(response);
  }
  response.data = reply.body;
  return Promise.reject(
    new AxiosError(
      `Request failed with status code ${status}`,
      status >= 500 ? AxiosError.ERR_BAD_RESPONSE : AxiosError.ERR_BAD_REQUEST,
      config,
      undefined,
      response,
    ),
  );
}

function requestLabel(path: string, params: Record<string, unknown>): string {
  if (path === '/search') {
    return `search:${String(params.type)}:${String(params.q)}`;
  }
  const [, kind, id] = path.split('/');
  return `${kind}:${id}`;
}

type TrackQuery = {
  title?: string;
  artist?: string;
  years?: { from: number; to: number };
  free?: string;
};

function parseTrackQuery(query: string): TrackQuery {
  const yearFilter = /\byear:(\d{4})(?:-(\d{4}))?/.exec(query);
  const years = yearFilter
    ? {
        years: {
          from: Number(yearFilter[1]),
          to: Number(yearFilter[2] ?? yearFilter[1]),
        },
      }
    : {};
  const rest = query.replace(/\byear:\d{4}(?:-\d{4})?/, '').trim();

  const titled = /^track:"(.*)" artist:"(.*)"$/.exec(rest);
  if (titled) {
    return { ...years, title: titled[1], artist: titled[2] };
  }
  const byArtist = /^artist:"(.*)"$/.exec(rest);
  if (byArtist) {
    return { ...years, artist: byArtist[1] };
  }
  return { ...years, free: rest };
}

function releasedWithin(
  track: FakeSpotifyTrack,
  years: { from: number; to: number },
): boolean {
  const year = Number(track.releaseDate?.slice(0, 4));
  return year >= years.from && year <= years.to;
}

// Deliberately looser than the matching rules under test: a shared word or a
// word prefix is enough to be returned. Deciding that a candidate is the
// requested artist or song is the job of the code under test, so this must not
// import or imitate the domain's normalization.
function recall(query: string, value: string): number {
  const asked = words(query);
  if (asked.length === 0) {
    const raw = query.trim().toLowerCase();
    return raw && value.toLowerCase().includes(raw) ? 1 : 0;
  }
  const present = words(value);
  return asked.reduce((score, word) => {
    if (present.includes(word)) {
      return score + 2;
    }
    return present.some((other) => other.startsWith(word)) ? score + 1 : score;
  }, 0);
}

function words(value: string): string[] {
  return value
    .normalize('NFKD')
    .replaceAll(/\p{M}/gu, '')
    .toLowerCase()
    .split(/[^\p{L}\p{N}]+/u)
    .filter(Boolean);
}
