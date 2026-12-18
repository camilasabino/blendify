import { AxiosError, AxiosHeaders, type AxiosResponse } from 'axios';
import { BusinessRuleError } from '@/domain/errors/business-rule.error';
import { CatalogUnavailableError } from '@/domain/errors/catalog-unavailable.error';
import type { RedisCacheService } from '@/infrastructure/cache/redis-cache.service';
import {
  SpotifyCatalogClient,
  type CatalogTokenSource,
} from './spotify-catalog.client';
import type { SpotifyApiClient } from './spotify-api.client';

type RawRequest = { params?: Record<string, unknown>; url?: string };

function createApi(data: unknown = { artists: { items: [] } }) {
  const raw = jest.fn((_token: string, _config: RawRequest) =>
    Promise.resolve({ data }),
  );
  const accessToken = jest.fn();
  const api = {
    raw,
    accessToken,
    isStatus: (error: unknown, ...statuses: number[]) =>
      error instanceof AxiosError &&
      statuses.includes(error.response?.status ?? 0),
    toSpotifyError: (operation: string, error: unknown) =>
      error instanceof AxiosError && error.response?.status === 429
        ? new BusinessRuleError('Spotify rate limit.', 'SPOTIFY_RATE_LIMITED')
        : new Error(`Spotify ${operation} failed`),
  } as unknown as SpotifyApiClient;
  return { api, raw, accessToken };
}

function httpError(status: number): AxiosError {
  return new AxiosError('Request failed', 'ERR_BAD_RESPONSE', undefined, {}, {
    status,
    statusText: 'error',
    headers: AxiosHeaders.from({}),
    data: {},
  } as AxiosResponse);
}

function networkError(): AxiosError {
  return new AxiosError('socket hang up', 'ECONNRESET');
}

function createTokens(...issued: string[]) {
  const queue = issued.length > 0 ? issued : ['app-token'];
  let index = 0;
  const tokens = {
    getAccessToken: jest.fn(() =>
      Promise.resolve(queue[Math.min(index++, queue.length - 1)]),
    ),
    invalidate: jest.fn(),
  } satisfies CatalogTokenSource;
  return tokens;
}

function createCache() {
  const store = new Map<string, unknown>();
  const setJson = jest.fn((key: string, value: unknown) => {
    store.set(key, value);
    return Promise.resolve();
  });
  const cache = {
    getJson: jest.fn((key: string) => Promise.resolve(store.get(key) ?? null)),
    setJson,
  } as unknown as RedisCacheService;
  return { cache, store, setJson };
}

describe('SpotifyCatalogClient', () => {
  it('authenticates catalog calls with the application token only', async () => {
    const { api, raw, accessToken } = createApi();
    const tokens = createTokens('app-token');

    await new SpotifyCatalogClient(api, tokens, 'AR').searchArtists('Sade');

    expect(tokens.getAccessToken).toHaveBeenCalledTimes(1);
    expect(raw).toHaveBeenCalledWith('app-token', expect.anything());
    expect(accessToken).not.toHaveBeenCalled();
  });

  it('sends the market to search requests when one is set', async () => {
    const { api, raw } = createApi({ tracks: { items: [] } });
    const client = new SpotifyCatalogClient(api, createTokens(), 'AR');

    await client.searchTracks('Sade');
    await client.resolveTrack('Sade', 'Smooth Operator');

    for (const [, config] of raw.mock.calls) {
      expect(config.params).toMatchObject({ market: 'AR' });
    }
  });

  it('keeps search caches separate per market', async () => {
    const { api, raw } = createApi();
    const { cache, store } = createCache();
    const tokens = createTokens();

    await new SpotifyCatalogClient(api, tokens, 'AR', cache).searchArtists(
      'Sade',
    );
    await new SpotifyCatalogClient(api, tokens, 'AR', cache).searchArtists(
      'Sade',
    );
    await new SpotifyCatalogClient(api, tokens, 'BR', cache).searchArtists(
      'Sade',
    );

    expect(raw).toHaveBeenCalledTimes(2);
    expect([...store.keys()]).toEqual([
      'spotify:search-artists:AR:sade:10',
      'spotify:search-artists:BR:sade:10',
    ]);
  });

  it('keeps a fully read artist search for 30 minutes and a track search for 5', async () => {
    const { api } = createApi({
      artists: { items: [{ id: 'sade', name: 'Sade' }, null] },
      tracks: { items: [] },
    });
    const { cache, setJson } = createCache();
    const client = new SpotifyCatalogClient(api, createTokens(), 'AR', cache);

    await client.searchArtists('Sade');
    await client.searchTracks('Sade');

    expect(setJson).toHaveBeenCalledWith(
      'spotify:search-artists:AR:sade:10',
      expect.anything(),
      30 * 60_000,
    );
    expect(setJson).toHaveBeenCalledWith(
      expect.stringContaining('spotify:search-tracks-v2:'),
      expect.anything(),
      5 * 60_000,
    );
  });

  it('keeps an artist search with discarded items for only 5 minutes', async () => {
    const { api } = createApi({
      artists: { items: [{ id: 'sade', name: 'Sade' }, { name: 'Sade' }] },
    });
    const { cache, setJson } = createCache();

    await new SpotifyCatalogClient(
      api,
      createTokens(),
      'AR',
      cache,
    ).searchArtists('Sade');

    expect(setJson).toHaveBeenCalledWith(
      'spotify:search-artists:AR:sade:10',
      expect.anything(),
      5 * 60_000,
    );
  });

  it.each([
    ['a rate limit', () => Promise.reject(httpError(429))],
    ['a server error', () => Promise.reject(httpError(503))],
    ['an unreadable page', () => Promise.resolve({ data: { artists: {} } })],
  ])('caches nothing for an artist search that hit %s', async (_, answer) => {
    const { api, raw } = createApi();
    raw.mockImplementationOnce(answer);
    const { cache, store } = createCache();

    await expect(
      new SpotifyCatalogClient(api, createTokens(), 'AR', cache).searchArtists(
        'Sade',
      ),
    ).rejects.toThrow();
    expect(store.size).toBe(0);
  });

  it('retries once with a fresh token after the application token is rejected', async () => {
    const { api, raw } = createApi({
      artists: { items: [{ id: 'sade', name: 'Sade' }] },
    });
    raw.mockRejectedValueOnce(httpError(401));
    const tokens = createTokens('expired-token', 'fresh-token');

    const artists = await new SpotifyCatalogClient(
      api,
      tokens,
      'AR',
    ).searchArtists('Sade');

    expect(artists.map((artist) => artist.name)).toEqual(['Sade']);
    expect(tokens.invalidate).toHaveBeenCalledTimes(1);
    expect(tokens.invalidate).toHaveBeenCalledWith('expired-token');
    expect(raw.mock.calls.map(([token]) => token)).toEqual([
      'expired-token',
      'fresh-token',
    ]);
  });

  it('reports the catalog as unavailable after a second rejection without retrying again', async () => {
    const { api, raw } = createApi();
    raw.mockRejectedValue(httpError(401));
    const tokens = createTokens('expired-token', 'fresh-token');

    await expect(
      new SpotifyCatalogClient(api, tokens, 'AR').searchArtists('Sade'),
    ).rejects.toBeInstanceOf(CatalogUnavailableError);
    expect(raw).toHaveBeenCalledTimes(2);
    expect(tokens.invalidate.mock.calls).toEqual([
      ['expired-token'],
      ['fresh-token'],
    ]);
  });

  it('reports the catalog as unavailable when the application token cannot be acquired', async () => {
    const { api, raw } = createApi();
    const tokens = createTokens();
    tokens.getAccessToken.mockRejectedValue(
      new Error('Spotify app token request failed (503)'),
    );
    const client = new SpotifyCatalogClient(api, tokens, 'AR');

    await expect(client.searchArtists('Sade')).rejects.toBeInstanceOf(
      CatalogUnavailableError,
    );
    await expect(
      client.resolveTrack('Sade', 'Smooth Operator'),
    ).rejects.toBeInstanceOf(CatalogUnavailableError);
    expect(raw).not.toHaveBeenCalled();
  });

  it('keeps a token endpoint rate limit as the Spotify quota error', async () => {
    const { api } = createApi();
    const tokens = createTokens();
    tokens.getAccessToken.mockRejectedValue(
      new BusinessRuleError('Spotify rate limit.', 'SPOTIFY_RATE_LIMITED'),
    );

    await expect(
      new SpotifyCatalogClient(api, tokens, 'AR').searchArtists('Sade'),
    ).rejects.toMatchObject({ code: 'SPOTIFY_RATE_LIMITED' });
  });

  it.each([
    ['HTTP 403', () => httpError(403)],
    ['HTTP 500', () => httpError(500)],
    ['HTTP 503', () => httpError(503)],
    ['a network failure', networkError],
  ])(
    'reports the catalog as unavailable on %s without retrying',
    async (_, makeError) => {
      const { api, raw } = createApi();
      raw.mockRejectedValueOnce(makeError());
      const tokens = createTokens();

      await expect(
        new SpotifyCatalogClient(api, tokens, 'AR').searchArtists('Sade'),
      ).rejects.toBeInstanceOf(CatalogUnavailableError);
      expect(raw).toHaveBeenCalledTimes(1);
      expect(tokens.invalidate).not.toHaveBeenCalled();
    },
  );

  it.each([400, 404])(
    'keeps HTTP %i as an ordinary request failure without retrying',
    async (status) => {
      const { api, raw } = createApi();
      raw.mockRejectedValueOnce(httpError(status));
      const tokens = createTokens();

      await expect(
        new SpotifyCatalogClient(api, tokens, 'AR').searchArtists('Sade'),
      ).rejects.toThrow('Spotify searchArtists failed');
      expect(raw).toHaveBeenCalledTimes(1);
      expect(tokens.invalidate).not.toHaveBeenCalled();
    },
  );

  it('keeps HTTP 429 as the Spotify quota error without retrying', async () => {
    const { api, raw } = createApi();
    raw.mockRejectedValueOnce(httpError(429));
    const tokens = createTokens();

    await expect(
      new SpotifyCatalogClient(api, tokens, 'AR').searchArtists('Sade'),
    ).rejects.toMatchObject({ code: 'SPOTIFY_RATE_LIMITED' });
    expect(raw).toHaveBeenCalledTimes(1);
    expect(tokens.invalidate).not.toHaveBeenCalled();
  });

  it('fetches uncached artists one by one through the single-artist endpoint', async () => {
    const { api, raw } = createApi({ id: 'sade', name: 'Sade' });

    await new SpotifyCatalogClient(api, createTokens(), 'AR').getArtistsByIds([
      'sade',
      'prince',
    ]);

    expect(raw.mock.calls.map(([, config]) => config.url)).toEqual([
      '/artists/sade',
      '/artists/prince',
    ]);
    for (const [, config] of raw.mock.calls) {
      expect(config.params).toBeUndefined();
    }
  });
});

describe('SpotifyCatalogClient artist link-back', () => {
  const artistPayload = {
    artists: {
      items: [
        {
          id: 'artist-1',
          name: 'Sade',
          images: [{ url: 'https://i.scdn.co/image/sade' }],
          external_urls: {
            spotify: 'https://open.spotify.com/artist/artist-1',
          },
        },
      ],
    },
  };

  it('maps and caches the Spotify artist URL', async () => {
    const { api, raw } = createApi(artistPayload);
    const { cache } = createCache();
    const client = new SpotifyCatalogClient(api, createTokens(), 'AR', cache);

    const [fresh] = await client.searchArtists('Sade');
    const [cached] = await client.searchArtists('Sade');

    expect(raw).toHaveBeenCalledTimes(1);
    expect(fresh.externalUrl).toBe('https://open.spotify.com/artist/artist-1');
    expect(cached.externalUrl).toBe('https://open.spotify.com/artist/artist-1');
  });

  it('keeps artists without a Spotify URL unlinked', async () => {
    const { api } = createApi({
      artists: { items: [{ id: 'artist-1', name: 'Sade' }] },
    });

    const [artist] = await new SpotifyCatalogClient(
      api,
      createTokens(),
      'AR',
    ).searchArtists('Sade');

    expect(artist.externalUrl).toBeUndefined();
  });
});

describe('SpotifyCatalogClient.searchTracks portable metadata', () => {
  const spotifyTrack = {
    id: 'track-1',
    name: 'Stay',
    duration_ms: 141_000,
    uri: 'spotify:track:track-1',
    artists: [
      { id: 'kid-id', name: 'The Kid LAROI' },
      { id: 'bieber-id', name: 'Justin Bieber' },
    ],
    external_ids: { isrc: 'usum72105936' },
    external_urls: { spotify: 'https://open.spotify.com/track/track-1' },
  };

  it('maps credited artists, isrc and external url', async () => {
    const { api } = createApi({ tracks: { items: [spotifyTrack] } });
    const client = new SpotifyCatalogClient(api, createTokens(), 'AR');

    const [track] = await client.searchTracks('Stay');

    expect(track.artistId.getValue()).toBe('kid-id');
    expect(track.artists).toEqual([
      { id: 'kid-id', name: 'The Kid LAROI' },
      { id: 'bieber-id', name: 'Justin Bieber' },
    ]);
    expect(track.isrc).toBe('USUM72105936');
    expect(track.externalUrl).toBe('https://open.spotify.com/track/track-1');
    expect(track.popularity).toBeNull();
  });

  it('maps a track without optional portable metadata', async () => {
    const { api } = createApi({
      tracks: {
        items: [
          {
            ...spotifyTrack,
            artists: [{ id: 'kid-id', name: 'The Kid LAROI' }],
            external_ids: {},
            external_urls: undefined,
          },
        ],
      },
    });
    const client = new SpotifyCatalogClient(api, createTokens(), 'AR');

    const [track] = await client.searchTracks('Stay');

    expect(track.artists).toEqual([{ id: 'kid-id', name: 'The Kid LAROI' }]);
    expect(track.isrc).toBeUndefined();
    expect(track.externalUrl).toBeUndefined();
  });

  it('round-trips portable metadata through the search cache', async () => {
    const { api, raw } = createApi({ tracks: { items: [spotifyTrack] } });
    const { cache, store } = createCache();
    const client = new SpotifyCatalogClient(api, createTokens(), 'AR', cache);

    await client.searchTracks('Stay');
    const [cached] = await client.searchTracks('Stay');

    expect(raw).toHaveBeenCalledTimes(1);
    expect(cached.artists).toEqual([
      { id: 'kid-id', name: 'The Kid LAROI' },
      { id: 'bieber-id', name: 'Justin Bieber' },
    ]);
    expect(cached.isrc).toBe('USUM72105936');
    expect(cached.externalUrl).toBe('https://open.spotify.com/track/track-1');
    expect(cached.popularity).toBeNull();
    expect(store.get('spotify:search-tracks-v2:AR:stay:10:0')).toEqual([
      expect.objectContaining({ popularity: null }),
    ]);
  });

  it('hydrates cache entries written before portable metadata existed', async () => {
    const { api, raw } = createApi();
    const { cache, store } = createCache();
    store.set('spotify:search-tracks-v2:AR:stay:10:0', [
      {
        id: 'track-1',
        name: 'Stay',
        artistId: 'kid-id',
        artistName: 'The Kid LAROI',
        durationMs: 141_000,
        popularity: 0,
        uri: 'spotify:track:track-1',
      },
    ]);
    const client = new SpotifyCatalogClient(api, createTokens(), 'AR', cache);

    const [track] = await client.searchTracks('Stay');

    expect(raw).not.toHaveBeenCalled();
    expect(track.artists).toEqual([{ id: 'kid-id', name: 'The Kid LAROI' }]);
    expect(track.isrc).toBeUndefined();
    expect(track.externalUrl).toBeUndefined();
    expect(track.popularity).toBe(0);
  });

  it('maps the catalog release date and precision of the resolved album', async () => {
    const { api } = createApi({
      tracks: {
        items: [
          {
            ...spotifyTrack,
            album: {
              name: 'F*CK LOVE 3',
              release_date: '2021-07-23',
              release_date_precision: 'day',
            },
          },
          {
            ...spotifyTrack,
            id: 'track-2',
            uri: 'spotify:track:track-2',
            album: {
              name: 'Old',
              release_date: '1981',
              release_date_precision: 'decade',
            },
          },
        ],
      },
    });
    const client = new SpotifyCatalogClient(api, createTokens(), 'AR');

    const [dated, unknownPrecision] = await client.searchTracks('Stay');

    expect(dated.releaseDate).toBe('2021-07-23');
    expect(dated.releaseDatePrecision).toBe('day');
    expect(unknownPrecision.releaseDate).toBe('1981');
    expect(unknownPrecision.releaseDatePrecision).toBeUndefined();
  });

  it('round-trips release metadata through the resolve cache', async () => {
    const { api, raw } = createApi({
      tracks: {
        items: [
          {
            ...spotifyTrack,
            album: {
              name: 'Stay',
              release_date: '2021-07',
              release_date_precision: 'month',
            },
          },
        ],
      },
    });
    const { cache } = createCache();
    const client = new SpotifyCatalogClient(api, createTokens(), 'AR', cache);

    await client.resolveTrack('The Kid LAROI', 'Stay');
    const cached = await client.resolveTrack('The Kid LAROI', 'Stay');

    expect(raw).toHaveBeenCalledTimes(1);
    expect(cached?.releaseDate).toBe('2021-07');
    expect(cached?.releaseDatePrecision).toBe('month');
  });

  it('reads a cached null and a cached entry with no popularity as unknown', async () => {
    const { api, raw } = createApi();
    const { cache, store } = createCache();
    store.set('spotify:search-tracks-v2:AR:stay:10:0', [
      {
        id: 'known-null',
        name: 'Stay',
        artistId: 'kid-id',
        artistName: 'The Kid LAROI',
        durationMs: 141_000,
        popularity: null,
        uri: 'spotify:track:known-null',
      },
      {
        id: 'absent',
        name: 'Stay Again',
        artistId: 'kid-id',
        artistName: 'The Kid LAROI',
        durationMs: 141_000,
        uri: 'spotify:track:absent',
      },
    ]);
    const client = new SpotifyCatalogClient(api, createTokens(), 'AR', cache);

    const tracks = await client.searchTracks('Stay');

    expect(raw).not.toHaveBeenCalled();
    expect(tracks.map((track) => track.popularity)).toEqual([null, null]);
  });

  it('keeps 73, a real zero, and an omitted score distinct', async () => {
    const { api } = createApi({
      tracks: {
        items: [
          {
            ...spotifyTrack,
            id: 'high',
            uri: 'spotify:track:high',
            popularity: 73,
          },
          {
            ...spotifyTrack,
            id: 'zero',
            uri: 'spotify:track:zero',
            popularity: 0,
          },
          { ...spotifyTrack, id: 'missing', uri: 'spotify:track:missing' },
        ],
      },
    });
    const client = new SpotifyCatalogClient(api, createTokens(), 'AR');

    const tracks = await client.searchTracks('Stay');

    expect(tracks.map((track) => track.popularity)).toEqual([73, 0, null]);
  });

  it('round-trips a real zero through the search cache', async () => {
    const { api, raw } = createApi({
      tracks: {
        items: [{ ...spotifyTrack, popularity: 0 }],
      },
    });
    const { cache } = createCache();
    const client = new SpotifyCatalogClient(api, createTokens(), 'AR', cache);

    await client.searchTracks('Stay');
    const [cached] = await client.searchTracks('Stay');

    expect(raw).toHaveBeenCalledTimes(1);
    expect(cached.popularity).toBe(0);
  });
});

describe('SpotifyCatalogClient explicit classification', () => {
  const base = {
    id: 'track-1',
    name: 'Stay',
    duration_ms: 141_000,
    uri: 'spotify:track:track-1',
    artists: [{ id: 'kid-id', name: 'The Kid LAROI' }],
  };

  it.each([
    ['explicit', true, true],
    ['clean', false, false],
    ['unreported', undefined, undefined],
    ['malformed', 'yes', undefined],
    ['null', null, undefined],
  ])('maps a %s Spotify classification', async (_case, raw, expected) => {
    const { api } = createApi({
      tracks: { items: [{ ...base, explicit: raw }] },
    });
    const client = new SpotifyCatalogClient(api, createTokens(), 'AR');

    const [track] = await client.searchTracks('Stay');

    expect(track.explicit).toBe(expected);
  });

  it('keeps a clean classification distinct from an unknown one through the cache', async () => {
    const { api, raw } = createApi({
      tracks: {
        items: [
          { ...base, explicit: false },
          { ...base, id: 'track-2', uri: 'spotify:track:track-2' },
        ],
      },
    });
    const { cache } = createCache();
    const client = new SpotifyCatalogClient(api, createTokens(), 'AR', cache);

    await client.searchTracks('Stay');
    const cached = await client.searchTracks('Stay');

    expect(raw).toHaveBeenCalledTimes(1);
    expect(cached.map((track) => track.explicit)).toEqual([false, undefined]);
  });

  it('carries the classification of a resolved track through the resolve cache', async () => {
    const { api, raw } = createApi({
      tracks: { items: [{ ...base, explicit: true }] },
    });
    const { cache } = createCache();
    const client = new SpotifyCatalogClient(api, createTokens(), 'AR', cache);

    await client.resolveTrack('The Kid LAROI', 'Stay');
    const cached = await client.resolveTrack('The Kid LAROI', 'Stay');

    expect(raw).toHaveBeenCalledTimes(1);
    expect(cached?.explicit).toBe(true);
  });
});

describe('SpotifyCatalogClient.resolveTrack', () => {
  it('attributes collaborations to the selected Spotify artist id', async () => {
    const { api } = createApi({
      tracks: {
        items: [
          {
            id: 'track-1',
            name: 'Mercy',
            duration_ms: 200_000,
            popularity: 70,
            uri: 'spotify:track:track-1',
            artists: [
              { id: 'guest-id', name: 'Guest' },
              { id: 'duffy-id', name: 'Duffy' },
            ],
          },
        ],
      },
    });
    const client = new SpotifyCatalogClient(api, createTokens(), 'AR');

    const track = await client.resolveTrack('Duffy', 'Mercy', {
      artistId: 'duffy-id',
    });

    expect(track?.artistId.getValue()).toBe('duffy-id');
    expect(track?.artistName).toBe('Duffy');
    expect(track?.artists).toEqual([
      { id: 'guest-id', name: 'Guest' },
      { id: 'duffy-id', name: 'Duffy' },
    ]);
  });

  it('keeps the provider title, album and credit order when matching on a featured artist', async () => {
    const { api } = createApi({
      tracks: {
        items: [
          {
            id: 'track-1',
            name: 'Mercy (Live at Abbey Road)',
            duration_ms: 200_000,
            uri: 'spotify:track:track-1',
            artists: [
              { id: 'lead-id', name: 'Lead' },
              { id: 'duffy-id', name: 'Duffy' },
              { id: 'third-id', name: 'Third' },
            ],
            album: {
              name: 'Rockferry (Deluxe)',
              images: [{ url: 'https://i.scdn.co/image/album' }],
            },
          },
        ],
      },
    });
    const client = new SpotifyCatalogClient(api, createTokens(), 'AR');

    const track = await client.resolveTrack('Duffy', 'Mercy', {
      artistId: 'duffy-id',
    });

    expect(track?.name).toBe('Mercy (Live at Abbey Road)');
    expect(track?.albumName).toBe('Rockferry (Deluxe)');
    expect(track?.albumImageUrl).toBe('https://i.scdn.co/image/album');
    expect(track?.artists.map((credit) => credit.name)).toEqual([
      'Lead',
      'Duffy',
      'Third',
    ]);
    expect(track?.artistId.getValue()).toBe('duffy-id');
  });

  it('returns null for a successful search without a usable match', async () => {
    const { api } = createApi({ tracks: { items: [] } });
    const client = new SpotifyCatalogClient(api, createTokens(), 'AR');

    await expect(
      client.resolveTrack('Sade', 'Unknown Song'),
    ).resolves.toBeNull();
  });

  it('returns null when Spotify rejects an individual lookup', async () => {
    const { api, raw } = createApi();
    raw.mockRejectedValueOnce(httpError(404));
    const client = new SpotifyCatalogClient(api, createTokens(), 'AR');

    await expect(
      client.resolveTrack('Sade', 'Smooth Operator'),
    ).resolves.toBeNull();
  });

  it('propagates a forbidden lookup as catalog unavailability instead of a missing track', async () => {
    const { api, raw } = createApi();
    raw.mockRejectedValueOnce(httpError(403));
    const client = new SpotifyCatalogClient(api, createTokens(), 'AR');

    await expect(
      client.resolveTrack('Sade', 'Smooth Operator'),
    ).rejects.toBeInstanceOf(CatalogUnavailableError);
  });

  it('propagates catalog unavailability instead of reporting a missing track', async () => {
    const { api, raw } = createApi();
    raw.mockRejectedValue(httpError(401));
    const client = new SpotifyCatalogClient(
      api,
      createTokens('expired-token', 'fresh-token'),
      'AR',
    );

    await expect(
      client.resolveTrack('Sade', 'Smooth Operator'),
    ).rejects.toBeInstanceOf(CatalogUnavailableError);
  });

  it('rejects homonyms when the selected artist id is absent', async () => {
    const { api } = createApi({
      tracks: {
        items: [
          {
            id: 'track-1',
            name: 'Mercy',
            duration_ms: 200_000,
            uri: 'spotify:track:track-1',
            artists: [{ id: 'stephen-id', name: 'Stephen Duffy' }],
          },
        ],
      },
    });
    const client = new SpotifyCatalogClient(api, createTokens(), 'AR');

    await expect(
      client.resolveTrack('Duffy', 'Mercy', { artistId: 'duffy-id' }),
    ).resolves.toBeNull();
  });
  it('resolves a name and title nothing to when Spotify homonyms share it', async () => {
    const item = (id: string, artistId: string) => ({
      id,
      name: 'Hiding Tonight',
      duration_ms: 200_000,
      uri: `spotify:track:${id}`,
      artists: [{ id: artistId, name: 'Alex Turner' }],
    });
    const { api } = createApi({
      tracks: { items: [item('t1', 'turner-am'), item('t2', 'turner-ht')] },
    });
    const client = new SpotifyCatalogClient(api, createTokens(), 'GB');

    await expect(
      client.resolveTrack('Alex Turner', 'Hiding Tonight'),
    ).resolves.toBeNull();
    const scoped = await client.resolveTrack('Alex Turner', 'Hiding Tonight', {
      artistId: 'turner-am',
    });
    expect(scoped?.id.getValue()).toBe('t1');
    expect(scoped?.artistId.getValue()).toBe('turner-am');
  });
});

describe('SpotifyCatalogClient.resolveTrack cache', () => {
  const smoothOperator = {
    id: 'track-1',
    name: 'Smooth Operator',
    duration_ms: 1000,
    uri: 'spotify:track:track-1',
    artists: [{ id: 'sade', name: 'Sade' }],
  };

  it('does not call Spotify twice for a repeated successful resolution', async () => {
    const { api, raw } = createApi({ tracks: { items: [smoothOperator] } });
    const { cache } = createCache();
    const client = new SpotifyCatalogClient(api, createTokens(), 'AR', cache);

    const first = await client.resolveTrack('Sade', 'Smooth Operator', {
      artistId: 'sade',
    });
    const second = await client.resolveTrack('Sade', 'Smooth Operator', {
      artistId: 'sade',
    });

    expect(raw).toHaveBeenCalledTimes(1);
    expect(first?.id.getValue()).toBe('track-1');
    expect(second?.id.getValue()).toBe('track-1');
    expect(second?.artistId.getValue()).toBe('sade');
  });

  it.each([
    [
      'a wrong match',
      {
        track: {
          id: 'wrong',
          name: '群青',
          artistId: 'yoasobi',
          artistName: 'YOASOBI',
          durationMs: 1000,
          popularity: null,
          uri: 'spotify:track:wrong',
        },
      },
    ],
    ['a no-match', { track: null }],
  ])(
    'does not reuse %s cached by the previous matching rules',
    async (_label, stale) => {
      const { api, raw } = createApi({
        tracks: {
          items: [
            {
              id: 'right',
              name: 'Idol',
              duration_ms: 1000,
              uri: 'spotify:track:right',
              artists: [{ id: 'yoasobi', name: 'YOASOBI' }],
            },
          ],
        },
      });
      const { cache, store } = createCache();
      const staleKey = `spotify:resolve-track-v2:AR:${encodeURIComponent('yoasobi\u0000idol')}:`;
      await cache.setJson(staleKey, stale, 60_000);
      const client = new SpotifyCatalogClient(api, createTokens(), 'AR', cache);

      const resolved = await client.resolveTrack('YOASOBI', 'Idol');

      expect(resolved?.id.getValue()).toBe('right');
      expect(raw).toHaveBeenCalledTimes(1);
      expect(store.has(staleKey)).toBe(true);
    },
  );

  it('does not call Spotify twice for a repeated confirmed no-match', async () => {
    const { api, raw } = createApi({ tracks: { items: [] } });
    const { cache } = createCache();
    const client = new SpotifyCatalogClient(api, createTokens(), 'AR', cache);

    expect(await client.resolveTrack('Sade', 'Unknown Song')).toBeNull();
    expect(await client.resolveTrack('Sade', 'Unknown Song')).toBeNull();

    expect(raw).toHaveBeenCalledTimes(1);
  });

  it('does not cache provider errors', async () => {
    const { api, raw } = createApi({ tracks: { items: [smoothOperator] } });
    raw.mockRejectedValueOnce(httpError(500));
    const { cache, store } = createCache();
    const client = new SpotifyCatalogClient(api, createTokens(), 'AR', cache);

    await expect(
      client.resolveTrack('Sade', 'Smooth Operator'),
    ).rejects.toBeInstanceOf(CatalogUnavailableError);
    expect(store.size).toBe(0);

    const retried = await client.resolveTrack('Sade', 'Smooth Operator');
    expect(retried?.id.getValue()).toBe('track-1');
    expect(raw).toHaveBeenCalledTimes(2);
  });

  it('does not cache quota or network failures', async () => {
    const { api, raw } = createApi({ tracks: { items: [smoothOperator] } });
    raw
      .mockRejectedValueOnce(httpError(429))
      .mockRejectedValueOnce(networkError());
    const { cache, store } = createCache();
    const client = new SpotifyCatalogClient(api, createTokens(), 'AR', cache);

    await expect(
      client.resolveTrack('Sade', 'Smooth Operator'),
    ).rejects.toMatchObject({ code: 'SPOTIFY_RATE_LIMITED' });
    await expect(
      client.resolveTrack('Sade', 'Smooth Operator'),
    ).rejects.toBeInstanceOf(CatalogUnavailableError);

    expect(store.size).toBe(0);
  });

  it('does not cache malformed responses', async () => {
    const { api, raw } = createApi({});
    const { cache, store } = createCache();
    const client = new SpotifyCatalogClient(api, createTokens(), 'AR', cache);

    await expect(
      client.resolveTrack('Sade', 'Smooth Operator'),
    ).rejects.toBeInstanceOf(CatalogUnavailableError);
    await expect(
      client.resolveTrack('Sade', 'Smooth Operator'),
    ).rejects.toBeInstanceOf(CatalogUnavailableError);

    expect(store.size).toBe(0);
    expect(raw).toHaveBeenCalledTimes(2);
  });

  it('keeps resolutions separate per expected artist id', async () => {
    const { api, raw } = createApi({ tracks: { items: [smoothOperator] } });
    const { cache } = createCache();
    const client = new SpotifyCatalogClient(api, createTokens(), 'AR', cache);

    const scoped = await client.resolveTrack('Sade', 'Smooth Operator', {
      artistId: 'sade',
    });
    const otherProfile = await client.resolveTrack('Sade', 'Smooth Operator', {
      artistId: 'other-sade',
    });

    expect(raw).toHaveBeenCalledTimes(2);
    expect(scoped?.id.getValue()).toBe('track-1');
    expect(otherProfile).toBeNull();
  });

  it('keeps resolutions separate per market', async () => {
    const { api, raw } = createApi({ tracks: { items: [smoothOperator] } });
    const { cache } = createCache();
    const tokens = createTokens();

    await new SpotifyCatalogClient(api, tokens, 'AR', cache).resolveTrack(
      'Sade',
      'Smooth Operator',
    );
    await new SpotifyCatalogClient(api, tokens, 'BR', cache).resolveTrack(
      'Sade',
      'Smooth Operator',
    );

    expect(raw).toHaveBeenCalledTimes(2);
    expect(raw.mock.calls.map(([, config]) => config.params?.market)).toEqual([
      'AR',
      'BR',
    ]);
  });
});

function rememberedCache() {
  const store = new Map<string, unknown>();
  const writes: unknown[][] = [];
  const cache = {
    getJson: (key: string) => Promise.resolve(store.get(key) ?? null),
    setJson: (key: string, value: unknown, ttl?: number) => {
      writes.push([key, value, ttl]);
      store.set(key, value);
      return Promise.resolve();
    },
  } as unknown as RedisCacheService;
  return { cache, store, writes };
}

describe('SpotifyCatalogClient seed artwork cache', () => {
  const sade = {
    id: 'sade',
    name: 'Sade',
    images: [{ url: 'https://i.scdn.co/image/sade' }],
  };
  const prince = {
    id: 'prince',
    name: 'Prince',
    images: [{ url: 'https://i.scdn.co/image/prince' }],
  };
  const smooth = {
    id: 'track-1',
    name: 'Smooth Operator',
    duration_ms: 1000,
    uri: 'spotify:track:track-1',
    artists: [{ id: 'sade', name: 'Sade' }],
    album: {
      name: 'Diamond Life',
      images: [{ url: 'https://i.scdn.co/image/diamond' }],
    },
  };

  function artistClient() {
    const { api, raw } = createApi();
    raw.mockImplementation((_token: string, config: RawRequest) => {
      const id = String(config.url).split('/').pop();
      return Promise.resolve({ data: id === 'prince' ? prince : sade });
    });
    const stored = rememberedCache();
    return {
      raw,
      ...stored,
      client: new SpotifyCatalogClient(api, createTokens(), 'AR', stored.cache),
    };
  }

  it('uses one single-artist request per cache miss and none when every id is cached', async () => {
    const { raw, writes, client } = artistClient();

    const cold = await client.getArtistsByIds(['sade', 'prince']);
    expect(raw.mock.calls.map(([, config]) => config.url)).toEqual([
      '/artists/sade',
      '/artists/prince',
    ]);
    for (const [, config] of raw.mock.calls) {
      expect(config.params).toBeUndefined();
      expect(config.url).not.toBe('/artists');
    }
    expect(cold.map((artist) => artist.imageUrl)).toEqual([
      'https://i.scdn.co/image/sade',
      'https://i.scdn.co/image/prince',
    ]);
    expect(writes).toContainEqual([
      'spotify:artist:sade',
      expect.objectContaining({ imageUrl: 'https://i.scdn.co/image/sade' }),
      30 * 60 * 1000,
    ]);

    raw.mockClear();
    const warm = await client.getArtistsByIds(['sade', 'prince']);

    expect(raw).not.toHaveBeenCalled();
    expect(warm.map((artist) => artist.imageUrl)).toEqual([
      'https://i.scdn.co/image/sade',
      'https://i.scdn.co/image/prince',
    ]);
  });

  it('asks Spotify only for the artist ids missing from the catalog cache', async () => {
    const { raw, store, client } = artistClient();
    store.set('spotify:artist:sade', {
      id: 'sade',
      name: 'Sade',
      imageUrl: 'https://i.scdn.co/image/sade',
    });

    const artists = await client.getArtistsByIds(['sade', 'prince']);

    expect(raw.mock.calls.map(([, config]) => config.url)).toEqual([
      '/artists/prince',
    ]);
    expect(artists.map((artist) => artist.id.getValue())).toEqual([
      'sade',
      'prince',
    ]);
  });

  it('uses one single-track request per cache miss and none when the track is cached', async () => {
    const { api, raw } = createApi(smooth);
    const { cache, writes } = rememberedCache();
    const client = new SpotifyCatalogClient(api, createTokens(), 'AR', cache);

    const [cold] = await client.getTracksByIds(['track-1']);
    const [warm] = await client.getTracksByIds(['track-1']);

    expect(raw).toHaveBeenCalledTimes(1);
    expect(raw.mock.calls[0][1]).toMatchObject({
      url: '/tracks/track-1',
      params: { market: 'AR' },
    });
    expect(raw.mock.calls[0][1].url).not.toBe('/tracks');
    expect(cold.albumImageUrl).toBe('https://i.scdn.co/image/diamond');
    expect(warm.albumImageUrl).toBe('https://i.scdn.co/image/diamond');
    expect(writes).toContainEqual([
      'spotify:track:AR:track-1',
      expect.objectContaining({
        albumImageUrl: 'https://i.scdn.co/image/diamond',
      }),
      30 * 60 * 1000,
    ]);
  });

  it('shares one in-flight track read across concurrent lookups', async () => {
    const { api, raw } = createApi();
    let release: (value: { data: typeof smooth }) => void = () => undefined;
    raw.mockImplementation(
      () =>
        new Promise((resolve) => {
          release = resolve;
        }),
    );
    const { cache } = createCache();
    const client = new SpotifyCatalogClient(api, createTokens(), 'AR', cache);

    const first = client.getTracksByIds(['track-1']);
    const second = client.getTracksByIds(['track-1']);
    await new Promise((resolve) => setImmediate(resolve));
    expect(raw).toHaveBeenCalledTimes(1);
    release({ data: smooth });

    const [left, right] = await Promise.all([first, second]);
    expect(left[0].albumImageUrl).toBe('https://i.scdn.co/image/diamond');
    expect(right[0].albumImageUrl).toBe('https://i.scdn.co/image/diamond');
    expect(raw).toHaveBeenCalledTimes(1);
  });

  it('caches an artist and a track that have no artwork and does not ask again', async () => {
    const artistApi = createApi({ id: 'sade', name: 'Sade', images: [] });
    const artistCache = createCache();
    const artists = new SpotifyCatalogClient(
      artistApi.api,
      createTokens(),
      'AR',
      artistCache.cache,
    );
    const [coldArtist] = await artists.getArtistsByIds(['sade']);
    const [warmArtist] = await artists.getArtistsByIds(['sade']);
    expect(coldArtist.imageUrl).toBeUndefined();
    expect(warmArtist.imageUrl).toBeUndefined();
    expect(artistApi.raw).toHaveBeenCalledTimes(1);

    const trackApi = createApi({
      id: 'track1',
      name: 'Smooth Operator',
      duration_ms: 1000,
      uri: 'spotify:track:track1',
      artists: [{ id: 'sade', name: 'Sade' }],
      album: { name: 'Diamond Life' },
    });
    const trackCache = createCache();
    const tracks = new SpotifyCatalogClient(
      trackApi.api,
      createTokens(),
      'AR',
      trackCache.cache,
    );
    const [coldTrack] = await tracks.getTracksByIds(['track1']);
    const [warmTrack] = await tracks.getTracksByIds(['track1']);
    expect(coldTrack.albumImageUrl).toBeUndefined();
    expect(warmTrack.albumImageUrl).toBeUndefined();
    expect(trackApi.raw).toHaveBeenCalledTimes(1);
  });

  it('does not retry a rate-limited or missing track', async () => {
    const limited = createApi();
    limited.raw.mockRejectedValueOnce(httpError(429));
    const limitedClient = new SpotifyCatalogClient(
      limited.api,
      createTokens(),
      'AR',
    );
    await expect(
      limitedClient.getTracksByIds(['track-1']),
    ).rejects.toMatchObject({ code: 'SPOTIFY_RATE_LIMITED' });
    expect(limited.raw).toHaveBeenCalledTimes(1);

    const missing = createApi();
    missing.raw.mockRejectedValueOnce(httpError(404));
    const missingClient = new SpotifyCatalogClient(
      missing.api,
      createTokens(),
      'AR',
    );
    await expect(missingClient.getTracksByIds(['gone'])).rejects.toThrow(
      'Spotify getTrack failed',
    );
    expect(missing.raw).toHaveBeenCalledTimes(1);
  });
});
