import { Logger } from '@nestjs/common';
import { emptySelectionFilters, PopularityMode } from '@melofuse/contracts';
import { AiIntentResolver } from '@/application/services/ai-intent-resolver.service';
import { measureGeneration } from '@/application/services/generation-metrics';
import { GenreTrackCatalogService } from '@/application/services/genre-track-catalog.service';
import type { DiscoveryCatalogPort } from '@/domain/repositories/discovery-catalog.port';
import {
  createFakeSpotifyCatalog,
  spotifyArtist,
  spotifyTrack,
} from '@/infrastructure/spotify/spotify-catalog.fake.testing';
import { GenerateArtistMixUseCase } from './generate-artist-mix.use-case';
import { GenerateDiscoverPlaylistUseCase } from './generate-discover-playlist.use-case';
import { GenerateGenreMixUseCase } from './generate-genre-mix.use-case';
import { GeneratePlaylistUseCase } from './generate-playlist.use-case';

type Counters = { requests: number; contributed: number };
type Metrics = {
  kind: string;
  tracksDelivered: number;
  spotify: { requests: number; operations: Record<string, Counters> };
  resolutions: { artist: object; track: object };
  fallbacks: object;
};

const seed = spotifyArtist('Xylograph');
const similar = ['Zephyrine', 'Quillon', 'Vantablue', 'Ossuary', 'Brindle'].map(
  spotifyArtist,
);
const homonyms = [spotifyArtist('Marrow'), spotifyArtist('Marrow')];
const songs = [seed, ...similar].flatMap((artist) =>
  ['One', 'Two'].map((title) =>
    spotifyTrack(`${artist.name} ${title}`, [artist]),
  ),
);
const songsOf = (name: string) =>
  songs
    .map((song) => song.title)
    .filter((title) => title.startsWith(`${name} `));

function lastFm(): DiscoveryCatalogPort {
  const chart = [...similar.map((artist) => artist.name)].map(
    (name, index) => ({
      artistName: name,
      name: `${name} One`,
      trackName: `${name} One`,
      rank: index + 1,
      playcount: 100 - index,
    }),
  );
  return {
    isConfigured: () => true,
    assertAvailable: () => undefined,
    getSimilarArtists: () =>
      Promise.resolve(
        ['Marrow', ...similar.map((artist) => artist.name)].map((name) => ({
          name,
        })),
      ),
    getSimilarTracks: () => Promise.resolve(chart),
    getTopTracksForArtist: (artist) =>
      Promise.resolve(
        songsOf(artist.name).map((trackName, index) => ({
          artistName: artist.name,
          trackName,
          rank: index + 1,
          playcount: 100 - index,
        })),
      ),
    getTopTracksForTag: () => Promise.resolve([]),
    getTopArtistsForTag: () =>
      Promise.resolve(similar.map((artist) => ({ name: artist.name }))),
    getTopTagsForArtist: () => Promise.resolve([]),
  };
}

function world() {
  const fake = createFakeSpotifyCatalog({
    artists: [seed, ...similar, ...homonyms],
    tracks: songs,
  });
  const catalogs = { forMarket: () => fake.catalog };
  const quota = { assertAvailable: () => undefined };
  const discovery = lastFm();
  const artistMix = new GenerateArtistMixUseCase(catalogs, quota, discovery);
  return {
    fake,
    resolver: new AiIntentResolver(catalogs),
    generate: new GeneratePlaylistUseCase(
      artistMix,
      new GenerateGenreMixUseCase(
        catalogs,
        new GenreTrackCatalogService(discovery, quota),
      ),
      new GenerateDiscoverPlaylistUseCase(
        artistMix,
        discovery,
        catalogs,
        quota,
      ),
    ),
  };
}

const common = {
  name: '',
  description: '',
  popularity: PopularityMode.BALANCED,
  orderMode: 'random' as const,
  filters: emptySelectionFilters(),
};

let lines: string[];

function emitted(): Metrics {
  const events = lines
    .filter((line) => line.startsWith('{'))
    .map((line) => JSON.parse(line) as Metrics & { event?: string })
    .filter((entry) => entry.event === 'generation.metrics');
  expect(events).toHaveLength(1);
  return events[0];
}

beforeEach(() => {
  lines = [];
  jest.spyOn(Logger.prototype, 'log').mockImplementation((message: unknown) => {
    lines.push(String(message));
  });
  jest.spyOn(Logger.prototype, 'warn').mockImplementation();
  jest.spyOn(Logger.prototype, 'debug').mockImplementation();
});

afterEach(() => jest.restoreAllMocks());

function expectConsistent(metrics: Metrics, sent: number, delivered: number) {
  const operations = Object.values(metrics.spotify.operations);
  expect(metrics.spotify.requests).toBe(sent);
  expect(operations.reduce((sum, { requests }) => sum + requests, 0)).toBe(
    sent,
  );
  for (const { requests, contributed } of operations) {
    expect(contributed).toBeLessThanOrEqual(requests);
  }
  expect(metrics.tracksDelivered).toBe(delivered);

  const logged = lines.join('\n');
  for (const item of [seed, ...similar, ...homonyms]) {
    expect(logged).not.toContain(item.id);
  }
  for (const song of songs) {
    expect(logged).not.toContain(song.id);
    expect(logged).not.toContain(song.title);
  }
}

describe('generation metrics over the real flows', () => {
  it('shows the artist searches of a Discover Artist that added no song', async () => {
    const { fake, generate } = world();

    const playlist = await generate.execute({
      ...common,
      kind: 'discover_artist',
      artistId: seed.id,
      artist: { id: seed.id, name: seed.name },
      targetTrackCount: 10,
    });

    const metrics = emitted();
    expectConsistent(metrics, fake.calls.length, playlist.tracks.length);
    expect(metrics.resolutions.artist).toEqual({ resolved: 5, homonyms: 1 });
    expect(metrics.spotify.operations.searchArtists).toMatchObject({
      requests: 6,
      contributed: 5,
    });
  });

  it('credits each resolve of an Artist Mix that reached the playlist', async () => {
    const { fake, generate } = world();
    const artists = similar.slice(0, 2);

    const playlist = await generate.execute({
      ...common,
      kind: 'artist_mix',
      artistIds: artists.map((artist) => artist.id),
      artists,
      tracksPerSeed: 2,
    });

    const metrics = emitted();
    expectConsistent(metrics, fake.calls.length, playlist.tracks.length);
    expect(metrics.spotify.operations.resolveTrack).toMatchObject({
      requests: 4,
      contributed: 4,
    });
    expect(metrics.fallbacks).toEqual({});
  });

  it('attributes the seed-artist fallback of a Genre Mix', async () => {
    const { fake, generate } = world();

    const playlist = await generate.execute({
      ...common,
      kind: 'genre_mix',
      genreIds: ['indie rock'],
      tracksPerSeed: 5,
    });

    const metrics = emitted();
    expectConsistent(metrics, fake.calls.length, playlist.tracks.length);
    expect(metrics.fallbacks).toEqual({
      genre_seed_artists: {
        spotifyRequests: fake.calls.length,
        contributed: fake.calls.length,
        lastfmRequests: 0,
      },
    });
  });

  it('attributes the similar-artist fallback of a Discover Track', async () => {
    const { fake, generate } = world();
    const [song] = songs;

    const playlist = await generate.execute({
      ...common,
      kind: 'discover_track',
      trackId: song.id,
      track: {
        id: song.id,
        name: song.title,
        artistId: seed.id,
        artistName: seed.name,
        uri: `spotify:track:${song.id}`,
      },
      targetTrackCount: 10,
    });

    const metrics = emitted();
    expectConsistent(metrics, fake.calls.length, playlist.tracks.length);
    expect(metrics.fallbacks).toHaveProperty('similar_artists');
    expect(metrics.resolutions.artist).toEqual({ resolved: 5 });
  });

  it('counts the artist searches of Create with AI', async () => {
    const { resolver } = world();

    await measureGeneration('ai_generation', () =>
      resolver.resolve({
        kind: 'artist_mix',
        artists: ['Zephyrine', 'Nobody At All'],
        genres: [],
        seedTracks: [],
        filters: {
          region: null,
          femaleVocals: false,
          releaseRange: null,
          excludeLive: false,
        },
        targetTrackCount: null,
        targetDurationMinutes: null,
        mood: null,
        popularity: null,
        orderMode: null,
        excludeArtists: [],
        excludeTracks: [],
        unsupportedConstraints: [],
      }),
    );

    expect(emitted().resolutions.artist).toEqual({
      resolved: 1,
      no_results: 1,
    });
  });
});
