import { emptySelectionFilters, type MusicRegion } from '@melofuse/contracts';
import { findGenre, type CatalogGenre } from '@/domain/genre/genre-catalog';
import type { CatalogProviderPort } from '@/domain/repositories/catalog-provider.port';
import {
  createFakeSpotifyCatalog,
  spotifyArtist,
  spotifyTrack,
  type FakeSpotifyArtist,
} from '@/infrastructure/spotify/spotify-catalog.fake.testing';
import type {
  ArtistTagCandidate,
  CatalogTrackCandidate,
  DiscoveryArtistIdentity,
  DiscoveryCatalogPort,
  SimilarArtistCandidate,
} from '@/domain/repositories/discovery-catalog.port';
import type { Track } from '@/domain/track/track.entity';
import { GenreTrackCatalogService } from './genre-track-catalog.service';

const TRACKS_PER_SEED = 4;

function chart(...artists: string[]): CatalogTrackCandidate[] {
  return artists.flatMap((artistName) =>
    [1, 2].map((n) => ({ artistName, trackName: `${artistName} song ${n}` })),
  );
}

function artists(...names: string[]): SimilarArtistCandidate[] {
  return names.map((name) => ({ name }));
}

function numbered(prefix: string, count: number): string[] {
  return Array.from({ length: count }, (_, i) => `${prefix} ${i + 1}`);
}

function tagged(...names: string[]): ArtistTagCandidate[] {
  return names.map((name) => ({ name, count: 100 }));
}

function identityKey(artist: DiscoveryArtistIdentity): string {
  return artist.mbid ?? artist.name;
}

function createWorld(input: {
  charts?: Record<string, CatalogTrackCandidate[]>;
  artistCharts?: Record<string, CatalogTrackCandidate[]>;
  tagArtists?: Record<string, SimilarArtistCandidate[]>;
  artistTags?: Record<string, ArtistTagCandidate[]>;
  artistSearch?: Record<string, FakeSpotifyArtist[]>;
}) {
  const spotify = createFakeSpotifyCatalog();
  const artistsByName = new Map<string, FakeSpotifyArtist>();
  const titlesByArtist = new Map<string, Set<string>>();
  const artist = (name: string): FakeSpotifyArtist => {
    let found = artistsByName.get(name);
    if (!found) {
      found = spotify.addArtist(spotifyArtist(name));
      artistsByName.set(name, found);
      spotify.listArtistSearch(
        name,
        [1, 2, 3].map((n) =>
          spotify.addTrack(spotifyTrack(`${name} deep cut ${n}`, [found!])),
        ),
      );
    }
    return found;
  };
  const publish = (artistName: string, title: string) => {
    const published = titlesByArtist.get(artistName) ?? new Set<string>();
    if (!published.has(title)) {
      spotify.addTrack(spotifyTrack(title, [artist(artistName)]));
      titlesByArtist.set(artistName, published.add(title));
    }
  };

  for (const [name, hits] of Object.entries(input.artistSearch ?? {})) {
    hits.forEach((hit) => spotify.addArtist(hit));
    spotify.on(`search:artist:${name}`, {
      body: { artists: { items: hits.map(spotify.artistJson) } },
    });
  }
  for (const entries of Object.values(input.charts ?? {})) {
    entries.forEach((entry) => publish(entry.artistName, entry.trackName));
  }
  for (const ranking of Object.values(input.tagArtists ?? {})) {
    for (const ranked of ranking) {
      const key = ranked.mbid ?? ranked.name;
      if (!input.artistTags?.[key]) {
        continue;
      }
      if (!input.artistSearch?.[ranked.name]) {
        artist(ranked.name);
      }
      const chartTitles =
        input.artistCharts?.[key]?.map((entry) => entry.trackName) ??
        [1, 2, 3].map((rank) => `${ranked.name} hit ${rank}`);
      if (!input.artistSearch?.[ranked.name]) {
        chartTitles.forEach((title) => publish(ranked.name, title));
      }
    }
  }

  const discovery = {
    isConfigured: () => true,
    assertAvailable: jest.fn(),
    getTopTracksForTag: jest.fn((tag: string) =>
      Promise.resolve(input.charts?.[tag] ?? []),
    ),
    getTopArtistsForTag: jest.fn((tag: string, limit = 20, page = 1) =>
      Promise.resolve(
        (input.tagArtists?.[tag] ?? []).slice((page - 1) * limit, page * limit),
      ),
    ),
    getSimilarArtists: jest.fn(),
    getSimilarTracks: jest.fn(),
    getTopTracksForArtist: jest.fn((artist: DiscoveryArtistIdentity) =>
      Promise.resolve(
        input.artistCharts?.[identityKey(artist)] ??
          [1, 2, 3].map((rank) => ({
            artistName: artist.name,
            trackName: `${artist.name} hit ${rank}`,
            rank,
          })),
      ),
    ),
    getTopTagsForArtist: jest.fn((artist: DiscoveryArtistIdentity) =>
      Promise.resolve(input.artistTags?.[identityKey(artist)] ?? []),
    ),
  } satisfies DiscoveryCatalogPort;
  const client = spotify.catalog;
  const provider = {
    resolveTrack: jest.fn(client.resolveTrack.bind(client)),
    searchArtists: jest.fn(client.searchArtists.bind(client)),
    searchTracks: jest.fn(client.searchTracks.bind(client)),
    getArtistsByIds: jest.fn(client.getArtistsByIds.bind(client)),
    getTracksByIds: jest.fn(client.getTracksByIds.bind(client)),
  } satisfies CatalogProviderPort;
  const service = new GenreTrackCatalogService(discovery, {
    assertAvailable: jest.fn(),
  });

  return { discovery, provider, service, spotify, artist };
}

function genres(...ids: string[]): CatalogGenre[] {
  return ids.map((id) => findGenre(id)!);
}

async function resolve(
  world: ReturnType<typeof createWorld>,
  genreIds: string[],
  region?: MusicRegion,
  tracksPerSeed = TRACKS_PER_SEED,
) {
  return world.service.resolve(
    world.provider,
    genres(...genreIds),
    'balanced',
    tracksPerSeed,
    region ? { filters: { ...emptySelectionFilters(), region } } : undefined,
  );
}

function requestedTags(world: ReturnType<typeof createWorld>): string[] {
  return [
    ...world.discovery.getTopTracksForTag.mock.calls.map(([tag]) => tag),
    ...world.discovery.getTopArtistsForTag.mock.calls.map(([tag]) => tag),
  ];
}

function taggedArtistNames(world: ReturnType<typeof createWorld>): string[] {
  return world.discovery.getTopTagsForArtist.mock.calls.map(
    ([artist]) => artist.name,
  );
}

function artistNames(tracks: Track[] | undefined): Set<string> {
  return new Set((tracks ?? []).map((t) => t.artistName));
}

describe('GenreTrackCatalogService regions', () => {
  it('keeps the genre chart flow without artist tag lookups when no region is selected', async () => {
    const world = createWorld({
      charts: { 'alternative rock': chart('Radiohead', 'Pixies', 'Blur') },
    });

    const { tracksByGenre } = await resolve(world, ['alternative rock']);

    expect(new Set(requestedTags(world))).toEqual(
      new Set(['alternative rock']),
    );
    expect(world.discovery.getTopTagsForArtist).not.toHaveBeenCalled();
    expect(tracksByGenre.get('genre:alternative rock')).toHaveLength(
      TRACKS_PER_SEED,
    );
  });

  it('qualifies regional artists by their genre tags, even outside the genre top artists', async () => {
    const world = createWorld({
      charts: { rock: chart('Queen', 'Nirvana') },
      tagArtists: {
        rock: artists('Queen', 'Nirvana'),
        argentina: artists('Tini', 'Charly García', 'Spinetta', 'Los Piojos'),
      },
      artistTags: {
        Tini: tagged('argentina', 'pop'),
        'Charly García': tagged('Rock Argentino', 'argentina', 'rock'),
        Spinetta: tagged('rock', 'argentina'),
        'Los Piojos': tagged('argentina', 'rock'),
      },
    });

    const { tracksByGenre } = await resolve(world, ['rock'], 'argentina', 3);

    expect(new Set(requestedTags(world))).toEqual(new Set(['argentina']));
    expect(artistNames(tracksByGenre.get('genre:rock'))).toEqual(
      new Set(['Charly García', 'Spinetta', 'Los Piojos']),
    );
  });

  it('stops inspecting regional artists once enough qualify', async () => {
    const regional = numbered('Band', 120);
    const world = createWorld({
      tagArtists: { argentina: artists(...regional) },
      artistTags: Object.fromEntries(
        regional.map((name) => [name, tagged('rock')]),
      ),
    });

    await resolve(world, ['rock'], 'argentina');

    expect(world.discovery.getTopTagsForArtist.mock.calls.length).toBeLessThan(
      2 * TRACKS_PER_SEED + 4,
    );
    expect(world.discovery.getTopArtistsForTag).toHaveBeenCalledTimes(1);
  });

  it('bounds tag lookups when few regional artists match', async () => {
    const regional = numbered('Folk act', 250);
    const world = createWorld({
      tagArtists: { argentina: artists(...regional) },
      artistTags: Object.fromEntries(
        regional.map((name) => [name, tagged('folk')]),
      ),
    });

    const { tracksByGenre } = await resolve(world, ['rock'], 'argentina');

    expect(tracksByGenre.get('genre:rock')).toEqual([]);
    expect(world.discovery.getTopTagsForArtist.mock.calls.length).toBeLessThan(
      regional.length / 2,
    );
  });

  it('reuses regional pages and artist tags across genres', async () => {
    const regional = numbered('Act', 60);
    const world = createWorld({
      tagArtists: { brazilian: artists(...regional) },
      artistTags: Object.fromEntries(
        regional.map((name, i) => [name, tagged(i % 2 ? 'pop' : 'rock')]),
      ),
    });

    const { tracksByGenre } = await resolve(
      world,
      ['rock', 'pop'],
      'brazilian',
    );

    const pages = world.discovery.getTopArtistsForTag.mock.calls.map(
      ([tag, , page]) => `${tag}:${page ?? 1}`,
    );
    expect(pages).toEqual([...new Set(pages)]);
    const taggedNames = taggedArtistNames(world);
    expect(taggedNames).toEqual([...new Set(taggedNames)]);
    expect(tracksByGenre.get('genre:rock')).toHaveLength(TRACKS_PER_SEED);
    expect(tracksByGenre.get('genre:pop')).toHaveLength(TRACKS_PER_SEED);
  });

  it('returns fewer tracks instead of dropping the region', async () => {
    const world = createWorld({
      charts: { rock: chart('Queen', 'Nirvana') },
      tagArtists: {
        rock: artists('Queen', 'Nirvana'),
        uruguay: artists('Jaime Roos'),
      },
      artistTags: { 'Jaime Roos': tagged('candombe', 'uruguay') },
    });

    const { tracksByGenre } = await resolve(world, ['rock'], 'uruguay');

    expect(tracksByGenre.get('genre:rock')).toEqual([]);
    expect(requestedTags(world)).not.toContain('rock');
    expect(world.provider.resolveTrack).not.toHaveBeenCalled();
    expect(world.provider.searchArtists).not.toHaveBeenCalled();
  });

  it('prefers one track from each qualified artist before repeating one', async () => {
    const regional = numbered('Rock act', 8);
    const world = createWorld({
      tagArtists: { argentina: artists(...regional) },
      artistTags: Object.fromEntries(
        regional.map((name) => [name, tagged('rock')]),
      ),
    });

    const { tracksByGenre } = await resolve(world, ['rock'], 'argentina', 8);

    const picked = tracksByGenre.get('genre:rock');
    expect(picked).toHaveLength(8);
    expect(artistNames(picked).size).toBe(8);
  });

  it('qualifies a regional artist repeated in the region ranking only once', async () => {
    const world = createWorld({
      tagArtists: {
        argentina: artists('Charly García', 'charly garcia', 'Spinetta'),
      },
      artistTags: {
        'Charly García': tagged('rock'),
        Spinetta: tagged('rock'),
      },
    });

    const { tracksByGenre } = await resolve(world, ['rock'], 'argentina');

    const charted = world.discovery.getTopTracksForArtist.mock.calls.map(
      ([artist]) => artist.name,
    );
    expect(charted).toEqual(['Charly García', 'Spinetta']);
    expect(artistNames(tracksByGenre.get('genre:rock'))).toEqual(
      new Set(['Charly García', 'Spinetta']),
    );
  });

  it('keeps the regional MBID through tag qualification and the artist chart', async () => {
    const argentine = { name: 'Sui Generis', mbid: 'mbid-argentine-band' };
    const homonym = { name: 'Sui Generis', mbid: 'mbid-other-artist' };
    const world = createWorld({
      tagArtists: { argentina: [homonym, argentine] },
      artistTags: { [argentine.mbid]: tagged('rock') },
      artistCharts: {
        [argentine.mbid]: [
          { artistName: 'Sui Generis', trackName: 'Botas Locas' },
        ],
        [homonym.mbid]: [
          { artistName: 'Sui Generis', trackName: 'Introducció' },
        ],
      },
    });

    await resolve(world, ['rock'], 'argentina');

    expect(world.discovery.getTopTagsForArtist.mock.calls).toEqual([
      [homonym],
      [argentine],
    ]);
    expect(world.discovery.getTopTracksForArtist.mock.calls).toEqual([
      [argentine, expect.any(Number)],
    ]);
    expect(world.provider.resolveTrack).toHaveBeenCalledWith(
      'Sui Generis',
      'Botas Locas',
      expect.anything(),
    );
    expect(world.provider.resolveTrack).not.toHaveBeenCalledWith(
      'Sui Generis',
      'Introducció',
      expect.anything(),
    );
  });

  it('qualifies homonymous regional artists with different MBIDs separately', async () => {
    const first = { name: 'Sui Generis', mbid: 'mbid-argentine-band' };
    const second = { name: 'Sui Generis', mbid: 'mbid-other-artist' };
    const world = createWorld({
      tagArtists: { argentina: [first, second] },
      artistTags: {
        [first.mbid]: tagged('rock'),
        [second.mbid]: tagged('rock'),
      },
    });

    await resolve(world, ['rock'], 'argentina');

    expect(
      world.discovery.getTopTracksForArtist.mock.calls.map(([a]) => a),
    ).toEqual([first, second]);
  });

  it('keeps qualifying regional artists without an MBID by name', async () => {
    const world = createWorld({
      tagArtists: { argentina: artists('Spinetta') },
      artistTags: { Spinetta: tagged('rock') },
    });

    const { tracksByGenre } = await resolve(world, ['rock'], 'argentina');

    expect(world.discovery.getTopTagsForArtist).toHaveBeenCalledWith({
      name: 'Spinetta',
    });
    expect(world.discovery.getTopTracksForArtist).toHaveBeenCalledWith(
      { name: 'Spinetta' },
      expect.any(Number),
    );
    expect(artistNames(tracksByGenre.get('genre:rock'))).toEqual(
      new Set(['Spinetta']),
    );
  });

  it('skips an ambiguous homonymous seed artist in the regional fallback', async () => {
    const suiGeneris = { name: 'Sui Generis', mbid: 'mbid-a' };
    const world = createWorld({
      tagArtists: { argentina: [suiGeneris, { name: 'Spinetta' }] },
      artistTags: { 'mbid-a': tagged('rock'), Spinetta: tagged('rock') },
      artistCharts: { 'mbid-a': [], Spinetta: [] },
      artistSearch: {
        'Sui Generis': [
          spotifyArtist('Sui Generis'),
          spotifyArtist('Sui Generis'),
        ],
      },
    });

    const { tracksByGenre } = await resolve(world, ['rock'], 'argentina');

    const searchedQueries = world.provider.searchTracks.mock.calls.map(
      ([query]) => query,
    );
    expect(searchedQueries).toEqual(['artist:"Spinetta"']);
    expect(artistNames(tracksByGenre.get('genre:rock'))).toEqual(
      new Set(['Spinetta']),
    );
  });

  it('uses a unique exact seed artist match in the regional fallback', async () => {
    const exact = spotifyArtist('Sui Generis');
    const world = createWorld({
      tagArtists: { argentina: [{ name: 'Sui Generis', mbid: 'mbid-a' }] },
      artistTags: { 'mbid-a': tagged('rock') },
      artistCharts: { 'mbid-a': [] },
      artistSearch: {
        'Sui Generis': [spotifyArtist('Other Artist'), exact],
      },
    });
    world.spotify.listArtistSearch('Sui Generis', [
      world.spotify.addTrack(spotifyTrack('Canción para mi muerte', [exact])),
    ]);

    const { tracksByGenre } = await resolve(world, ['rock'], 'argentina');

    expect(world.provider.searchTracks).toHaveBeenCalledWith(
      'artist:"Sui Generis"',
      expect.anything(),
    );
    expect(artistNames(tracksByGenre.get('genre:rock'))).toEqual(
      new Set(['Sui Generis']),
    );
  });

  it('takes only the fallback search results credited to the resolved seed artist', async () => {
    const world = createWorld({
      tagArtists: { argentina: [{ name: 'Spinetta' }] },
      artistTags: { Spinetta: tagged('rock') },
      artistCharts: { Spinetta: [] },
    });
    const seed = world.artist('Spinetta');
    const namesake = world.spotify.addArtist(spotifyArtist('Spinetta'));
    const band = world.artist('Spinetta Jade');
    const own = world.spotify.addTrack(spotifyTrack('Seguir viviendo', [seed]));
    const shared = world.spotify.addTrack(
      spotifyTrack('Rezo por vos', [band, seed]),
    );
    world.spotify.on('search:artist:Spinetta', {
      body: {
        artists: { items: [seed, band].map(world.spotify.artistJson) },
      },
    });
    world.spotify.listArtistSearch('Spinetta', [
      world.spotify.addTrack(spotifyTrack('Alma de diamante', [band])),
      own,
      world.spotify.addTrack(spotifyTrack('Otra canción', [namesake])),
      shared,
    ]);

    const { tracksByGenre } = await resolve(world, ['rock'], 'argentina');

    const picked = tracksByGenre.get('genre:rock') ?? [];
    expect(picked.map((track) => track.name)).toContain('Seguir viviendo');
    expect(new Set(picked.map((track) => track.artistId.getValue()))).toEqual(
      new Set([seed.id]),
    );
    expect(picked.map((track) => track.name)).not.toContain('Alma de diamante');
    expect(picked.map((track) => track.name)).not.toContain('Otra canción');
  });

  it('requests a bounded window of artist matches per seed artist', async () => {
    const world = createWorld({
      tagArtists: { argentina: [{ name: 'Spinetta' }] },
      artistTags: { Spinetta: tagged('rock') },
      artistCharts: { Spinetta: [] },
    });

    await resolve(world, ['rock'], 'argentina');

    expect(world.provider.searchArtists).toHaveBeenCalledWith('Spinetta', 10);
  });

  it('reports the genre lookup as unavailable when every tag lookup fails', async () => {
    const world = createWorld({
      tagArtists: { argentina: artists('Soda Stereo', 'Charly García') },
    });
    world.discovery.getTopTagsForArtist.mockRejectedValue(new Error('down'));

    await expect(resolve(world, ['rock'], 'argentina')).rejects.toMatchObject({
      code: 'GENRE_LOOKUP_UNAVAILABLE',
    });
  });

  it('reports the genre lookup as unavailable when the region cannot be loaded', async () => {
    const world = createWorld({});
    world.discovery.getTopArtistsForTag.mockRejectedValue(new Error('down'));

    await expect(resolve(world, ['rock'], 'argentina')).rejects.toMatchObject({
      code: 'GENRE_LOOKUP_UNAVAILABLE',
    });
    expect(world.discovery.getTopTracksForTag).not.toHaveBeenCalled();
  });
});

describe('GenreTrackCatalogService collected tracks', () => {
  async function collected(entries: CatalogTrackCandidate[], needed: number) {
    const world = createWorld({ charts: { jazz: entries } });
    const result = await resolve(world, ['jazz'], undefined, needed);
    return [...result.tracksByGenre.values()].flat();
  }

  it('drops compilation tracks credited to Various Artists', async () => {
    const tracks = await collected(
      [
        { artistName: 'Various Artists', trackName: 'Compilation Cut' },
        { artistName: 'Miles Davis', trackName: 'So What' },
      ],
      2,
    );

    expect(tracks.map((track) => track.name)).toEqual(['So What']);
  });

  it('caps one artist while collecting, so others can still fill the genre', async () => {
    const tracks = await collected(
      Array.from({ length: 8 }, (_, index) => ({
        artistName: 'Prolific',
        trackName: `Prolific song ${index}`,
      })),
      5,
    );

    expect(tracks).toHaveLength(3);
  });
});
