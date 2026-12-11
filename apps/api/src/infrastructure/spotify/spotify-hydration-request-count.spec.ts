import { RedisCacheService } from '@/infrastructure/cache/redis-cache.service';
import type { RedisConnection } from '@/infrastructure/cache/redis-connection';
import { InFlightRequests } from './in-flight-requests';
import type { SpotifyApiClient } from './spotify-api.client';
import { SpotifyCatalogClient } from './spotify-catalog.client';
import { SpotifyPlaylistClient } from './spotify-playlist.client';

const LIBRARY_PAGE_SIZE = 10;

const memoryCache = () =>
  new RedisCacheService({
    readyClient: () => null,
  } as unknown as RedisConnection);

const range = (count: number) =>
  Array.from({ length: count }, (_, index) => `p${index}`);

function libraryPagesOf(ids: string[]): string[][] {
  return range(Math.ceil(ids.length / LIBRARY_PAGE_SIZE)).map((_, page) =>
    ids.slice(page * LIBRARY_PAGE_SIZE, (page + 1) * LIBRARY_PAGE_SIZE),
  );
}

function listingApi(accountPlaylistIds: string[]) {
  const request = jest.fn(
    (
      _operation: string,
      _token: string,
      { params }: { params: { offset: number; limit: number } },
    ) =>
      Promise.resolve({
        items: accountPlaylistIds
          .slice(params.offset, params.offset + params.limit)
          .map((id) => ({
            id,
            images: [{ url: `https://img.example/${id}` }],
          })),
        next:
          params.offset + params.limit < accountPlaylistIds.length
            ? 'next'
            : null,
      }),
  );
  const api = {
    request,
    accessToken: () => Promise.resolve('user-token'),
  } as unknown as SpotifyApiClient;
  return { api, request };
}

function itemsApi(pages: Array<Array<{ id: string; local?: boolean }>>) {
  const raw = jest.fn(
    (_token: string, { params }: { params: { offset: number } }) =>
      Promise.resolve({
        data: {
          items: (pages[params.offset / 50] ?? []).map(({ id, local }) => ({
            item: {
              id: local ? null : id,
              name: `Song ${id}`,
              uri: `spotify:track:${id}`,
              duration_ms: 1_000,
              artists: [{ id: 'artist-1', name: 'Artist' }],
            },
          })),
          next: params.offset / 50 + 1 < pages.length ? 'next' : null,
        },
      }),
  );
  const api = {
    raw,
    accessToken: () => Promise.resolve('user-token'),
    isStatus: () => false,
    toSpotifyError: (_operation: string, error: unknown) => error,
  } as unknown as SpotifyApiClient;
  return { api, raw };
}

describe('Spotify request counts of on-demand hydration', () => {
  it('lists the account once while browsing every Library page', async () => {
    const library = range(50);
    const { api, request } = listingApi(library);
    const cache = memoryCache();
    const inFlight = new InFlightRequests();

    for (const page of libraryPagesOf(library)) {
      const covers = await new SpotifyPlaylistClient(
        'user-1',
        api,
        cache,
        inFlight,
      ).getPlaylistCovers(page, library);
      expect(covers.size).toBe(page.length);
    }

    expect(request).toHaveBeenCalledTimes(1);
  });

  it('shares one listing between concurrent Library pages', async () => {
    const library = range(50);
    const { api, request } = listingApi(library);
    const cache = memoryCache();
    const inFlight = new InFlightRequests();

    const results = await Promise.all(
      libraryPagesOf(library).map((page) =>
        new SpotifyPlaylistClient(
          'user-1',
          api,
          cache,
          inFlight,
        ).getPlaylistCovers(page, library),
      ),
    );

    expect(results.map((covers) => covers.size)).toEqual([10, 10, 10, 10, 10]);
    expect(request).toHaveBeenCalledTimes(1);
  });

  it('stays bounded for a Library spread over the whole lookup window', async () => {
    const library = range(250);
    const { api, request } = listingApi(library);
    const client = new SpotifyPlaylistClient('user-1', api, memoryCache());
    const found: number[] = [];

    for (const page of libraryPagesOf(library.slice(0, 200))) {
      found.push((await client.getPlaylistCovers(page, library)).size);
    }
    expect(found.every((size) => size === LIBRARY_PAGE_SIZE)).toBe(true);
    expect(request).toHaveBeenCalledTimes(1 + 2 + 3 + 4);

    request.mockClear();
    const beyond = library.slice(200, 210);
    await client.getPlaylistCovers(beyond, library);
    await client.getPlaylistCovers(beyond, library);
    expect(request).toHaveBeenCalledTimes(4);
  });

  it('caches no cover of a playlist outside the Library', async () => {
    const { api } = listingApi(['mine', 'someone-elses']);
    const cache = memoryCache();

    await new SpotifyPlaylistClient('user-1', api, cache).getPlaylistCovers(
      ['mine'],
      ['mine'],
    );

    await expect(
      cache.getJson('spotify:playlist-cover:user-1:someone-elses'),
    ).resolves.toBeNull();
  });

  it('reads a playlist once for concurrent detail requests', async () => {
    const { api, raw } = itemsApi([[{ id: 't1' }]]);
    const client = new SpotifyPlaylistClient('user-1', api, memoryCache());

    await Promise.all([
      client.getPlaylistTracks('playlist-1'),
      client.getPlaylistTracks('playlist-1'),
    ]);

    expect(raw).toHaveBeenCalledTimes(1);
  });

  it('needs one request for a full playlist even when it has more songs', async () => {
    const full = range(50).map((id) => ({ id }));
    const { api, raw } = itemsApi([full, [{ id: 'extra' }]]);

    const tracks = await new SpotifyPlaylistClient(
      'user-1',
      api,
    ).getPlaylistTracks('playlist-1');

    expect(tracks).toHaveLength(50);
    expect(raw).toHaveBeenCalledTimes(1);
  });

  it('reads the next page when unplayable entries leave room', async () => {
    const { api, raw } = itemsApi([
      [{ id: 'a' }, { id: 'b', local: true }],
      [{ id: 'c' }],
    ]);

    const tracks = await new SpotifyPlaylistClient(
      'user-1',
      api,
    ).getPlaylistTracks('playlist-1');

    expect(tracks?.map((track) => track.id.getValue())).toEqual(['a', 'c']);
    expect(raw).toHaveBeenCalledTimes(2);
  });

  it('never reads more than four pages of one playlist', async () => {
    const { api, raw } = itemsApi(range(10).map((id) => [{ id, local: true }]));

    await new SpotifyPlaylistClient('user-1', api).getPlaylistTracks('local');

    expect(raw).toHaveBeenCalledTimes(4);
  });

  it('fetches each artist once across concurrent and repeated lookups', async () => {
    const raw = jest.fn((_token: string, { url }: { url: string }) => {
      const id = url.split('/').pop();
      return Promise.resolve({ data: { id, name: `Artist ${id}` } });
    });
    const api = {
      raw,
      isStatus: () => false,
    } as unknown as SpotifyApiClient;
    const cache = memoryCache();
    const inFlight = new InFlightRequests();
    const catalog = () =>
      new SpotifyCatalogClient(
        api,
        { getAccessToken: () => Promise.resolve('app'), invalidate: jest.fn() },
        'AR',
        cache,
        inFlight,
      );

    await Promise.all([
      catalog().getArtistsByIds(['a']),
      catalog().getArtistsByIds(['a']),
    ]);
    await catalog().getArtistsByIds(['a']);

    expect(raw).toHaveBeenCalledTimes(1);
  });
});
