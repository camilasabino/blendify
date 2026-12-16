import { normalizeArtistName } from '@/domain/artist/artist-name-match';
import type { RedisCacheService } from '@/infrastructure/cache/redis-cache.service';
import type { SpotifyApiClient } from './spotify-api.client';
import {
  SpotifyCatalogClient,
  type CatalogTokenSource,
} from './spotify-catalog.client';

export type FakeSpotifyArtist = { id: string; name: string };

export type FakeSpotifyTrack = {
  id: string;
  title: string;
  artistIds: string[];
  albumName?: string;
};

export type FakeSpotifyCatalogInput = {
  artists: FakeSpotifyArtist[];
  tracks: FakeSpotifyTrack[];
  reverseResults?: boolean;
  hiddenFromArtistSearch?: string[];
};

type RawRequest = { url?: string; params?: Record<string, unknown> };

export function createFakeSpotifyCatalog(input: FakeSpotifyCatalogInput) {
  const artistsById = new Map(input.artists.map((a) => [a.id, a]));
  const requests: string[] = [];
  const store = new Map<string, unknown>();
  const cache = {
    getJson: (key: string) => Promise.resolve(store.get(key) ?? null),
    setJson: (key: string, value: unknown) => {
      store.set(key, value);
      return Promise.resolve();
    },
  } as unknown as RedisCacheService;
  const ordered = <T>(items: T[]): T[] =>
    input.reverseResults ? [...items].reverse() : items;

  const trackJson = (track: FakeSpotifyTrack) => ({
    id: track.id,
    name: track.title,
    duration_ms: 200_000,
    popularity: 50,
    uri: `spotify:track:${track.id}`,
    artists: track.artistIds.map((id) => artistsById.get(id)!),
    album: { name: track.albumName ?? `${track.title} (single)`, images: [] },
  });

  const searchArtists = (query: string, limit: number) =>
    ordered(
      input.artists.filter(
        (a) =>
          !input.hiddenFromArtistSearch?.includes(a.id) &&
          contains(a.name, query),
      ),
    ).slice(0, limit);

  const searchTracks = (query: string, limit: number) => {
    const title = /track:"([^"]*)"/.exec(query)?.[1];
    const artist = /artist:"([^"]*)"/.exec(query)?.[1];
    return ordered(
      input.tracks.filter(
        (track) =>
          (title === undefined || contains(track.title, title)) &&
          (artist === undefined ||
            track.artistIds.some((id) =>
              contains(artistsById.get(id)!.name, artist),
            )),
      ),
    ).slice(0, limit);
  };

  const raw = (_token: string, config: RawRequest) => {
    const url = config.url ?? '';
    const params = config.params ?? {};
    if (url === '/search') {
      const query = String(params.q);
      const limit = Number(params.limit ?? 10);
      requests.push(`search:${String(params.type)}:${query}`);
      return Promise.resolve({
        data:
          params.type === 'artist'
            ? { artists: { items: searchArtists(query, limit) } }
            : { tracks: { items: searchTracks(query, limit).map(trackJson) } },
      });
    }
    const [, kind, id] = url.split('/');
    requests.push(`${kind}:${id}`);
    if (kind === 'artists') {
      return Promise.resolve({ data: artistsById.get(id) });
    }
    const track = input.tracks.find((t) => t.id === id);
    return Promise.resolve({ data: track ? trackJson(track) : undefined });
  };

  const api = {
    raw: jest.fn(raw),
    accessToken: jest.fn(),
    isStatus: () => false,
    toSpotifyError: (_operation: string, error: unknown) => error,
  } as unknown as SpotifyApiClient;
  const tokens: CatalogTokenSource = {
    getAccessToken: () => Promise.resolve('fake-app-token'),
    invalidate: () => undefined,
  };

  return {
    catalog: new SpotifyCatalogClient(api, tokens, 'GB', cache),
    requests,
    cacheKeys: () => [...store.keys()],
  };
}

function contains(value: string, query: string): boolean {
  const needle = normalizeArtistName(query);
  return needle.length > 0 && normalizeArtistName(value).includes(needle);
}
