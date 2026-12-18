import { GenreTrackCatalogService } from '@/application/services/genre-track-catalog.service';
import type { CatalogProviderPort } from '@/domain/repositories/catalog-provider.port';
import type { ProviderQuotaPort } from '@/domain/repositories/provider-quota.port';
import type {
  ArtistTagCandidate,
  CatalogTrackCandidate,
  DiscoveryArtistIdentity,
  DiscoveryCatalogPort,
  SimilarArtistCandidate,
  SimilarTrackCandidate,
} from '@/domain/repositories/discovery-catalog.port';
import type { Track } from '@/domain/track/track.entity';
import {
  createFakeSpotifyCatalog,
  spotifyArtist,
  spotifyTrack,
  type FakeSpotifyArtist,
  type FakeSpotifyTrack,
} from '@/infrastructure/spotify/spotify-catalog.fake.testing';
import { GenerateArtistMixUseCase } from './generate-artist-mix.use-case';
import { GenerateDiscoverPlaylistUseCase } from './generate-discover-playlist.use-case';
import { GenerateGenreMixUseCase } from './generate-genre-mix.use-case';

export type TrackFixture = Omit<FakeSpotifyTrack, 'id' | 'title' | 'artistIds'>;

export type TrackRelease = Pick<
  TrackFixture,
  'albumName' | 'releaseDate' | 'releaseDatePrecision'
>;

export type TrackSnapshot = {
  id: string;
  name: string;
  artistId: string;
  artistName: string;
  uri: string;
};

export function titles(
  artistName: string,
  count: number,
  offset = 1,
): string[] {
  return Array.from(
    { length: count },
    (_, index) => `${artistName} Song ${index + offset}`,
  );
}

export function numbered(prefix: string, count: number, offset = 1): string[] {
  return Array.from(
    { length: count },
    (_, index) => `${prefix} ${index + offset}`,
  );
}

export function versionKeys(tracks: readonly Track[]): Set<string> {
  return new Set(
    tracks.map(
      (track) =>
        `${track.artistId.getValue()}::${track.name.replace(/ - .*$/, '')}`,
    ),
  );
}

export type WorldInput = {
  artists?: ReadonlyArray<string | FakeSpotifyArtist>;
  artistCharts?: Record<string, readonly string[]>;
  unresolvable?: ReadonlySet<string>;
  tagCharts?: Record<string, CatalogTrackCandidate[]>;
  tagArtists?: Record<string, SimilarArtistCandidate[]>;
  artistTags?: Record<string, ArtistTagCandidate[]>;
  failingTagLookups?: ReadonlySet<string>;
  similarArtists?: ReadonlyArray<string | SimilarArtistCandidate>;
  similarTracks?: SimilarTrackCandidate[];
  searchTracks?: Record<string, readonly string[]>;
  releases?: Record<string, TrackRelease>;
};

function lastFmDouble(input: WorldInput) {
  return {
    isConfigured: () => true,
    assertAvailable: jest.fn(),
    getSimilarArtists: jest.fn(() =>
      Promise.resolve(
        (input.similarArtists ?? []).map((artist) =>
          typeof artist === 'string' ? { name: artist, match: 1 } : artist,
        ),
      ),
    ),
    getSimilarTracks: jest.fn(() => Promise.resolve(input.similarTracks ?? [])),
    getTopArtistsForTag: jest.fn((tag: string, limit = 50, page = 1) =>
      Promise.resolve(
        (input.tagArtists?.[tag] ?? []).slice((page - 1) * limit, page * limit),
      ),
    ),
    getTopTracksForTag: jest.fn((tag: string) =>
      Promise.resolve(input.tagCharts?.[tag] ?? []),
    ),
    getTopTracksForArtist: jest.fn(
      (artist: DiscoveryArtistIdentity, limit = 50) =>
        Promise.resolve(
          (input.artistCharts?.[artist.name] ?? [])
            .slice(0, limit)
            .map((trackName, index) => ({
              artistName: artist.name,
              trackName,
              rank: index + 1,
              playcount: 100_000 - index,
            })),
        ),
    ),
    getTopTagsForArtist: jest.fn((artist: DiscoveryArtistIdentity) =>
      input.failingTagLookups?.has(artist.name)
        ? Promise.reject(new Error('Last.fm unavailable'))
        : Promise.resolve(
            input.artistTags?.[artist.mbid ?? artist.name] ??
              input.artistTags?.[artist.name] ??
              [],
          ),
    ),
  } satisfies DiscoveryCatalogPort;
}

type WorldOptions = {
  rateLimited?: boolean;
  quota?: ProviderQuotaPort;
};

export function createWorld(
  input: WorldInput = {},
  options: WorldOptions = {},
) {
  const spotify = createFakeSpotifyCatalog({
    rateLimited: options.rateLimited,
  });
  const artistsByName = new Map<string, FakeSpotifyArtist>();
  const tracksByCredit = new Map<string, FakeSpotifyTrack>();

  const artist = (name: string): FakeSpotifyArtist => {
    let found = artistsByName.get(name);
    if (!found) {
      found = spotify.addArtist(spotifyArtist(name));
      artistsByName.set(name, found);
      spotify.listArtistSearch(name, []);
    }
    return found;
  };
  const track = (
    artistName: string,
    title: string,
    fixture: TrackFixture = {},
  ): FakeSpotifyTrack => {
    const key = `${artistName}\u0000${title}`;
    let found = tracksByCredit.get(key);
    if (!found) {
      found = spotify.addTrack(
        spotifyTrack(title, [artist(artistName)], {
          ...input.releases?.[title],
          ...fixture,
        }),
      );
      tracksByCredit.set(key, found);
    }
    return found;
  };
  const publish = (artistName: string, title: string) => {
    artist(artistName);
    if (!input.unresolvable?.has(title)) {
      track(artistName, title);
    }
  };

  for (const declared of input.artists ?? []) {
    if (typeof declared === 'string') {
      artist(declared);
    } else {
      artistsByName.set(declared.name, spotify.addArtist(declared));
      spotify.listArtistSearch(declared.name, []);
    }
  }
  for (const [name, chart] of Object.entries(input.artistCharts ?? {})) {
    artist(name);
    chart.forEach((title) => publish(name, title));
  }
  for (const chart of Object.values(input.tagCharts ?? {})) {
    chart.forEach((entry) => publish(entry.artistName, entry.trackName));
  }
  for (const ranking of Object.values(input.tagArtists ?? {})) {
    ranking.forEach((entry) => artist(entry.name));
  }
  for (const similar of input.similarArtists ?? []) {
    artist(typeof similar === 'string' ? similar : similar.name);
  }
  input.similarTracks?.forEach((entry) =>
    publish(entry.artistName, entry.name),
  );
  for (const [name, listed] of Object.entries(input.searchTracks ?? {})) {
    spotify.listArtistSearch(
      name,
      listed.map((title) => track(name, title)),
    );
  }

  const client = spotify.catalog;
  const catalog = {
    resolveTrack: jest.fn(client.resolveTrack.bind(client)),
    searchArtists: jest.fn(client.searchArtists.bind(client)),
    searchTracks: jest.fn(client.searchTracks.bind(client)),
    getArtistsByIds: jest.fn(client.getArtistsByIds.bind(client)),
    getTracksByIds: jest.fn(client.getTracksByIds.bind(client)),
  } satisfies CatalogProviderPort;

  const discovery = lastFmDouble(input);
  const catalogs = { forMarket: () => catalog };
  const quota = options.quota ?? { assertAvailable: jest.fn() };
  const artistMix = new GenerateArtistMixUseCase(catalogs, quota, discovery);
  const genreMix = new GenerateGenreMixUseCase(
    catalogs,
    new GenreTrackCatalogService(discovery, quota),
  );
  const discover = new GenerateDiscoverPlaylistUseCase(
    artistMix,
    discovery,
    catalogs,
    quota,
  );

  return {
    spotify,
    discovery,
    catalog,
    resolveTrack: catalog.resolveTrack,
    artistMix,
    genreMix,
    discover,
    artist,
    track,
    recording: (
      artistName: string,
      title: string,
      fixture: TrackFixture = {},
    ) => spotify.addTrack(spotifyTrack(title, [artist(artistName)], fixture)),
    artistId: (name: string): string => artist(name).id,
    snapshot: (name: string) => ({ id: artist(name).id, name }),
    trackSnapshot: (artistName: string, title: string): TrackSnapshot => {
      const { id } = track(artistName, title);
      return {
        id,
        name: title,
        artistId: artist(artistName).id,
        artistName,
        uri: `spotify:track:${id}`,
      };
    },
  };
}

export type World = ReturnType<typeof createWorld>;
