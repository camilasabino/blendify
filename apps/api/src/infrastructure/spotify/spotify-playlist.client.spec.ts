import { RedisCacheService } from '@/infrastructure/cache/redis-cache.service';
import type { RedisConnection } from '@/infrastructure/cache/redis-connection';
import type { SpotifyApiClient } from './spotify-api.client';
import { SpotifyPlaylistClient } from './spotify-playlist.client';

function createApi(items: unknown[]) {
  const raw = jest.fn((_token: string, config: { url?: string }) =>
    Promise.resolve({
      data: config.url?.endsWith('/items')
        ? { items, total: items.length, next: null }
        : { id: 'playlist-1', name: 'Mix', items: { total: items.length } },
    }),
  );
  const api = {
    raw,
    accessToken: jest.fn(() => Promise.resolve('user-token')),
    isStatus: () => false,
    toSpotifyError: (_operation: string, error: unknown) => error,
  } as unknown as SpotifyApiClient;
  return Object.assign(api, { calls: raw });
}

describe('SpotifyPlaylistClient.getPlaylistTracks', () => {
  it('maps portable metadata of playlist items', async () => {
    const api = createApi([
      {
        item: {
          id: 'track-1',
          name: 'Stay',
          uri: 'spotify:track:track-1',
          duration_ms: 141_000,
          artists: [
            { id: 'kid-id', name: 'The Kid LAROI' },
            { id: 'bieber-id', name: 'Justin Bieber' },
          ],
          external_ids: { isrc: 'USUM72105936' },
          external_urls: { spotify: 'https://open.spotify.com/track/track-1' },
        },
      },
    ]);

    const tracks = await new SpotifyPlaylistClient(
      'user-1',
      api,
    ).getPlaylistTracks('playlist-1');
    const [track] = tracks ?? [];

    expect(track.artistId.getValue()).toBe('kid-id');
    expect(track.artists).toEqual([
      { id: 'kid-id', name: 'The Kid LAROI' },
      { id: 'bieber-id', name: 'Justin Bieber' },
    ]);
    expect(track.isrc).toBe('USUM72105936');
    expect(track.externalUrl).toBe('https://open.spotify.com/track/track-1');
    expect(track.popularity).toBeNull();
  });

  it('maps the explicit classification of playlist items without inferring a missing one', async () => {
    const item = (id: string, explicit?: boolean) => ({
      item: {
        id,
        name: id,
        uri: `spotify:track:${id}`,
        duration_ms: 1_000,
        artists: [{ id: 'a', name: 'A' }],
        explicit,
      },
    });
    const api = createApi([item('t1', true), item('t2', false), item('t3')]);

    const tracks = await new SpotifyPlaylistClient(
      'user-1',
      api,
    ).getPlaylistTracks('playlist-1');

    expect(tracks?.map((track) => track.explicit)).toEqual([
      true,
      false,
      undefined,
    ]);
  });

  it('keeps playlist-item popularity of 73, zero, and omitted distinct', async () => {
    const api = createApi([
      {
        item: {
          id: 'high',
          name: 'High',
          uri: 'spotify:track:high',
          duration_ms: 1_000,
          popularity: 73,
          artists: [{ id: 'artist-1', name: 'Artist' }],
        },
      },
      {
        item: {
          id: 'zero',
          name: 'Zero',
          uri: 'spotify:track:zero',
          duration_ms: 1_000,
          popularity: 0,
          artists: [{ id: 'artist-1', name: 'Artist' }],
        },
      },
      {
        item: {
          id: 'missing',
          name: 'Missing',
          uri: 'spotify:track:missing',
          duration_ms: 1_000,
          artists: [{ id: 'artist-1', name: 'Artist' }],
        },
      },
    ]);

    const tracks = await new SpotifyPlaylistClient(
      'user-1',
      api,
    ).getPlaylistTracks('playlist-1');

    expect(tracks?.map((track) => track.popularity)).toEqual([73, 0, null]);
  });

  it('falls back to the attributed artist when credits are unusable', async () => {
    const api = createApi([
      {
        track: {
          id: 'track-2',
          name: 'Local',
          uri: 'spotify:track:track-2',
          duration_ms: 1_000,
          artists: [{ name: '  ' }],
        },
      },
    ]);

    const tracks = await new SpotifyPlaylistClient(
      'user-1',
      api,
    ).getPlaylistTracks('playlist-1');
    const [track] = tracks ?? [];

    expect(track.artists).toEqual([{ id: 'unknown', name: 'Unknown Artist' }]);
    expect(track.isrc).toBeUndefined();
    expect(track.externalUrl).toBeUndefined();
  });
});

describe('SpotifyPlaylistClient.getPlaylistSnapshot error handling', () => {
  function createFailingApi(status: number) {
    const error = Object.assign(new Error(`status ${status}`), { status });
    const raw = jest.fn(() => Promise.reject(error));
    return {
      raw,
      accessToken: jest.fn(() => Promise.resolve('user-token')),
      isStatus: (err: unknown, ...statuses: number[]) =>
        statuses.includes((err as { status: number }).status),
      toSpotifyError: (_operation: string, err: unknown) =>
        new Error(`spotify error: ${(err as { status: number }).status}`),
    } as unknown as SpotifyApiClient;
  }

  it('returns null on a 404 (confirmed gone)', async () => {
    const api = createFailingApi(404);
    const snapshot = await new SpotifyPlaylistClient(
      'user-1',
      api,
    ).getPlaylistSnapshot('playlist-1');

    expect(snapshot).toBeNull();
  });

  it('throws on a 403 instead of treating it as gone', async () => {
    const api = createFailingApi(403);

    await expect(
      new SpotifyPlaylistClient('user-1', api).getPlaylistSnapshot(
        'playlist-1',
      ),
    ).rejects.toThrow('spotify error: 403');
  });
});

describe('SpotifyPlaylistClient.listLibraryPlaylistIds', () => {
  function createPaginatedApi(totalPlaylists: number, pageSize: number) {
    const raw = jest.fn(
      (_token: string, config: { params?: { offset?: number } }) => {
        const offset = config.params?.offset ?? 0;
        const remaining = Math.max(totalPlaylists - offset, 0);
        const items = Array.from(
          { length: Math.min(pageSize, remaining) },
          (_, i) => ({ id: `playlist-${offset + i}` }),
        );
        const nextOffset = offset + items.length;
        return Promise.resolve({
          data: {
            items,
            total: totalPlaylists,
            next: nextOffset < totalPlaylists ? `offset=${nextOffset}` : null,
          },
        });
      },
    );
    return {
      raw,
      request: async (
        _operation: string,
        token: string,
        config: { params?: { offset?: number } },
      ) => (await raw(token, config)).data,
      accessToken: jest.fn(() => Promise.resolve('user-token')),
      isStatus: () => false,
      toSpotifyError: (_operation: string, error: unknown) => error,
    } as unknown as SpotifyApiClient;
  }

  it('paginates past the first page and includes a playlist that only appears later', async () => {
    const api = createPaginatedApi(120, 50);
    const client = new SpotifyPlaylistClient('user-1', api);

    const ids = await client.listLibraryPlaylistIds();

    expect(ids.size).toBe(120);
    expect(ids.has('playlist-0')).toBe(true);
    expect(ids.has('playlist-119')).toBe(true);
  });

  it('throws instead of returning a partial set when the page cap is hit with more data remaining', async () => {
    const raw = jest.fn((_token: string, _config: unknown) =>
      Promise.resolve({
        data: {
          items: [{ id: 'playlist-x' }],
          total: 100_000,
          next: 'offset=50',
        },
      }),
    );
    const api = {
      raw,
      request: async (_operation: string, token: string, config: unknown) =>
        (await raw(token, config)).data,
      accessToken: jest.fn(() => Promise.resolve('user-token')),
      isStatus: () => false,
      toSpotifyError: (_operation: string, error: unknown) => error,
    } as unknown as SpotifyApiClient;
    const client = new SpotifyPlaylistClient('user-1', api);

    await expect(client.listLibraryPlaylistIds()).rejects.toThrow();
  });
});

describe('SpotifyPlaylistClient.createPlaylist', () => {
  function clientReturning(data: unknown) {
    const request = jest.fn(() => Promise.resolve(data));
    const api = {
      request,
      accessToken: jest.fn(() => Promise.resolve('user-token')),
    } as unknown as SpotifyApiClient;
    return { client: new SpotifyPlaylistClient('user-1', api), request };
  }

  it('returns the created playlist id and link', async () => {
    const { client, request } = clientReturning({
      id: 'created-1',
      external_urls: { spotify: 'https://open.spotify.com/playlist/created-1' },
    });

    await expect(
      client.createPlaylist({ userId: 'u', name: 'Mix', description: '' }),
    ).resolves.toEqual({
      id: 'created-1',
      url: 'https://open.spotify.com/playlist/created-1',
    });
    expect(request).toHaveBeenCalledTimes(1);
  });

  it('treats a success response without a playlist id as an unknown outcome', async () => {
    const { client, request } = clientReturning({});

    await expect(
      client.createPlaylist({ userId: 'u', name: 'Mix', description: '' }),
    ).rejects.toMatchObject({
      code: 'SPOTIFY_OUTCOME_UNKNOWN',
      failure: { operation: 'createPlaylist' },
    });
    expect(request).toHaveBeenCalledTimes(1);
  });
});

describe('SpotifyPlaylistClient on-demand metadata', () => {
  const item = {
    item: {
      id: 'track-1',
      name: 'Stay',
      uri: 'spotify:track:track-1',
      duration_ms: 141_000,
      artists: [{ id: 'artist-1', name: 'Artist' }],
    },
  };

  const memoryCache = () =>
    new RedisCacheService({
      readyClient: () => null,
    } as unknown as RedisConnection);

  function coverApi(pages: Array<Array<{ id: string; url?: string }>>) {
    const request = jest.fn(
      (
        _operation: string,
        _token: string,
        config: { params: { offset: number; limit: number } },
      ) => {
        const index = config.params.offset / config.params.limit;
        return Promise.resolve({
          items: (pages[index] ?? []).map(({ id, url }) => ({
            id,
            images: url ? [{ url }] : null,
          })),
          next: index + 1 < pages.length ? 'next' : null,
        });
      },
    );
    const api = {
      request,
      accessToken: jest.fn(() => Promise.resolve('user-token')),
    } as unknown as SpotifyApiClient;
    return { api, request };
  }

  afterEach(() => jest.useRealTimers());

  it('serves playlist tracks from cache until the five minute lifetime ends', async () => {
    jest.useFakeTimers();
    const api = createApi([item]);
    const client = new SpotifyPlaylistClient('user-1', api, memoryCache());

    await client.getPlaylistTracks('playlist-1');
    jest.advanceTimersByTime(5 * 60 * 1000 - 1);
    const cached = await client.getPlaylistTracks('playlist-1');
    expect(api.calls).toHaveBeenCalledTimes(1);
    expect(cached?.map((track) => track.name)).toEqual(['Stay']);

    jest.advanceTimersByTime(1);
    await client.getPlaylistTracks('playlist-1');
    expect(api.calls).toHaveBeenCalledTimes(2);
  });

  it('keeps cached tracks private to the account that fetched them', async () => {
    const api = createApi([item]);
    const cache = memoryCache();

    await new SpotifyPlaylistClient('user-1', api, cache).getPlaylistTracks(
      'playlist-1',
    );
    await new SpotifyPlaylistClient('user-2', api, cache).getPlaylistTracks(
      'playlist-1',
    );

    expect(api.calls).toHaveBeenCalledTimes(2);
  });

  it('refreshes the cached tracks when a playlist is synced', async () => {
    const cache = memoryCache();
    const stale = createApi([item]);
    const fresh = createApi([{ item: { ...item.item, name: 'Renamed' } }]);

    await new SpotifyPlaylistClient('user-1', stale, cache).getPlaylistTracks(
      'playlist-1',
    );
    const client = new SpotifyPlaylistClient('user-1', fresh, cache);
    await client.getPlaylistSnapshot('playlist-1');
    fresh.calls.mockClear();
    const tracks = await client.getPlaylistTracks('playlist-1');

    expect(tracks?.map((track) => track.name)).toEqual(['Renamed']);
    expect(fresh.calls).not.toHaveBeenCalled();
  });

  it('returns null for a playlist that Spotify no longer has', async () => {
    const api = {
      raw: jest.fn(() => Promise.reject(new Error('gone'))),
      accessToken: jest.fn(() => Promise.resolve('user-token')),
      isStatus: (_error: unknown, status: number) => status === 404,
    } as unknown as SpotifyApiClient;

    await expect(
      new SpotifyPlaylistClient('user-1', api).getPlaylistTracks('gone'),
    ).resolves.toBeNull();
  });

  it('resolves covers for many playlists from one listing and caches misses', async () => {
    const { api, request } = coverApi([
      [{ id: 'a', url: 'https://image-cdn.example/a' }, { id: 'b' }],
    ]);
    const client = new SpotifyPlaylistClient('user-1', api, memoryCache());

    const first = await client.getPlaylistCovers(['a', 'b', 'deleted']);
    const second = await client.getPlaylistCovers(['a', 'b', 'deleted']);

    expect([...first]).toEqual([['a', 'https://image-cdn.example/a']]);
    expect([...second]).toEqual([...first]);
    expect(request).toHaveBeenCalledTimes(1);
  });

  it('stops paging as soon as every requested cover is found', async () => {
    const { api, request } = coverApi([
      [{ id: 'other' }],
      [{ id: 'a', url: 'https://image-cdn.example/a' }],
      [{ id: 'unrelated' }],
    ]);

    await new SpotifyPlaylistClient('user-1', api).getPlaylistCovers(['a']);

    expect(request).toHaveBeenCalledTimes(2);
  });

  it('bounds the cover lookup to four pages', async () => {
    const { api, request } = coverApi(
      Array.from({ length: 10 }, (_, index) => [{ id: `p${index}` }]),
    );

    await new SpotifyPlaylistClient('user-1', api).getPlaylistCovers([
      'missing',
    ]);

    expect(request).toHaveBeenCalledTimes(4);
  });
});
