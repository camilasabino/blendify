import {
  emptySelectionFilters,
  PopularityMode,
  type SelectionFilters,
} from '@melofuse/contracts';
import type { AiIntent } from '@/domain/ai/ai-intent';
import type {
  ArtistTagCandidate,
  DiscoveryArtistIdentity,
  DiscoveryCatalogPort,
  SimilarArtistCandidate,
  SimilarTrackCandidate,
} from '@/domain/repositories/discovery-catalog.port';
import type { Track } from '@/domain/track/track.entity';
import { buildAiExecutionPlan } from '@/application/services/ai-execution-plan';
import { toTrackResponse } from '@/application/dto/playlist-response.dto';
import { GenreTrackCatalogService } from '@/application/services/genre-track-catalog.service';
import {
  createFakeSpotifyCatalog,
  type FakeSpotifyArtist,
  type FakeSpotifyCatalogInput,
  type FakeSpotifyTrack,
} from '@/infrastructure/spotify/spotify-catalog.fake.testing';
import { GenerateArtistMixUseCase } from './generate-artist-mix.use-case';
import { GenerateDiscoverPlaylistUseCase } from './generate-discover-playlist.use-case';
import { GenerateGenreMixUseCase } from './generate-genre-mix.use-case';

const INDIE_ROCK = 'indie rock';
const INDIE_TAGS: ArtistTagCandidate[] = [{ name: 'indie rock', count: 100 }];

const ALEX_TURNER: FakeSpotifyArtist = {
  id: 'sp-alex-turner-arctic',
  name: 'Alex Turner',
};
const HOMONYM: FakeSpotifyArtist = {
  id: 'sp-alex-turner-hardtechno',
  name: 'Alex Turner',
};
const MILES_KANE: FakeSpotifyArtist = {
  id: 'sp-miles-kane',
  name: 'Miles Kane',
};

const BANDS = ['The Coral', 'The Cribs', 'Maxïmo Park'];

function bandArtists(): FakeSpotifyArtist[] {
  return BANDS.map((name) => ({ id: `sp-${slug(name)}`, name }));
}

function bandTracks(): FakeSpotifyTrack[] {
  return BANDS.flatMap((name) =>
    [1, 2, 3].map((n) => ({
      id: `${slug(name)}-${n}`,
      title: `${name} Song ${n}`,
      artistIds: [`sp-${slug(name)}`],
    })),
  );
}

const SUBMARINE: FakeSpotifyTrack[] = [
  { id: 'stuck', title: 'Stuck on the Puzzle', artistIds: [ALEX_TURNER.id] },
  { id: 'hiding', title: 'Hiding Tonight', artistIds: [ALEX_TURNER.id] },
  {
    id: 'standing',
    title: 'Standing Next to Me',
    artistIds: [MILES_KANE.id, ALEX_TURNER.id],
  },
];
const DEEP_IMPACT: FakeSpotifyTrack = {
  id: 'deep-impact',
  title: 'Deep Impact - Original Mix',
  artistIds: [HOMONYM.id],
  albumName: '100% Hardtechno Compilation',
};

const MERGED_ALEX_TURNER_CHART = [
  'Deep Impact',
  'Stuck on the Puzzle',
  'Standing Next to Me',
];

type SpotifyWorld = Omit<FakeSpotifyCatalogInput, 'artists' | 'tracks'> & {
  homonymInArtistSearch: boolean;
  extraTracks?: FakeSpotifyTrack[];
  extraArtists?: FakeSpotifyArtist[];
};

function spotify(world: SpotifyWorld) {
  return createFakeSpotifyCatalog({
    artists: [
      ALEX_TURNER,
      HOMONYM,
      MILES_KANE,
      ...bandArtists(),
      ...(world.extraArtists ?? []),
    ],
    tracks: [
      DEEP_IMPACT,
      ...SUBMARINE,
      ...bandTracks(),
      ...(world.extraTracks ?? []),
    ],
    reverseResults: world.reverseResults,
    hiddenFromArtistSearch: world.homonymInArtistSearch ? [] : [HOMONYM.id],
  });
}

type LastFmWorld = {
  regionArtists?: SimilarArtistCandidate[];
  artistTags?: Record<string, ArtistTagCandidate[]>;
  artistCharts?: Record<string, string[]>;
  tagCharts?: Record<string, Array<[artist: string, title: string]>>;
  similarArtists?: SimilarArtistCandidate[];
  similarTracks?: SimilarTrackCandidate[];
};

function lastFm(world: LastFmWorld) {
  const key = (artist: DiscoveryArtistIdentity) => artist.mbid ?? artist.name;
  return {
    isConfigured: () => true,
    getTopArtistsForTag: jest.fn((tag: string, limit = 50, page = 1) =>
      Promise.resolve(
        tag === 'british'
          ? (world.regionArtists ?? []).slice((page - 1) * limit, page * limit)
          : [],
      ),
    ),
    getTopTagsForArtist: jest.fn((artist: DiscoveryArtistIdentity) =>
      Promise.resolve(
        world.artistTags?.[key(artist)] ??
          world.artistTags?.[artist.name] ??
          [],
      ),
    ),
    getTopTracksForArtist: jest.fn((artist: DiscoveryArtistIdentity) =>
      Promise.resolve(
        (
          world.artistCharts?.[key(artist)] ??
          world.artistCharts?.[artist.name] ??
          []
        ).map((trackName, index) => ({
          artistName: artist.name,
          trackName,
          rank: index + 1,
          playcount: 100_000 - index,
        })),
      ),
    ),
    getTopTracksForTag: jest.fn((tag: string) =>
      Promise.resolve(
        (world.tagCharts?.[tag] ?? []).map(([artistName, trackName], i) => ({
          artistName,
          trackName,
          rank: i + 1,
          playcount: 100_000 - i,
        })),
      ),
    ),
    getSimilarArtists: jest.fn(() =>
      Promise.resolve(world.similarArtists ?? []),
    ),
    getSimilarTracks: jest.fn(() => Promise.resolve(world.similarTracks ?? [])),
  } satisfies DiscoveryCatalogPort;
}

function useCases(
  discovery: DiscoveryCatalogPort,
  fake: ReturnType<typeof spotify>,
) {
  const catalogs = { forMarket: () => fake.catalog };
  const quota = { assertAvailable: jest.fn() };
  const artistMix = new GenerateArtistMixUseCase(catalogs, quota, discovery);
  return {
    artistMix,
    genreMix: new GenerateGenreMixUseCase(
      catalogs,
      new GenreTrackCatalogService(discovery, quota),
    ),
    discover: new GenerateDiscoverPlaylistUseCase(
      artistMix,
      discovery,
      catalogs,
      quota,
    ),
  };
}

const BRITISH_INDIE: LastFmWorld = {
  regionArtists: [
    { name: 'Alex Turner', mbid: 'mbid-alex-turner' },
    ...BANDS.map((name) => ({ name })),
  ],
  artistTags: {
    'mbid-alex-turner': INDIE_TAGS,
    ...Object.fromEntries(BANDS.map((name) => [name, INDIE_TAGS])),
  },
  artistCharts: {
    'mbid-alex-turner': MERGED_ALEX_TURNER_CHART,
    ...Object.fromEntries(
      BANDS.map((name) => [name, [1, 2, 3].map((n) => `${name} Song ${n}`)]),
    ),
  },
};

function britishGenreMix(
  generators: ReturnType<typeof useCases>,
  filters: Partial<SelectionFilters> = { region: 'british' },
  tracksPerSeed = 15,
) {
  return generators.genreMix.execute({
    kind: 'genre_mix',
    name: '',
    description: '',
    genreIds: [INDIE_ROCK],
    tracksPerSeed,
    popularity: PopularityMode.BALANCED,
    filters: { ...emptySelectionFilters(), ...filters },
  });
}

function creditedIds(tracks: readonly Track[]): Set<string> {
  return new Set(tracks.map((track) => track.artistId.getValue()));
}

function titlesOf(tracks: readonly Track[]): string[] {
  return tracks.map((track) => track.name);
}

function slug(value: string): string {
  return value.toLowerCase().replaceAll(/[^a-z0-9]+/g, '-');
}

describe('catalog artist identity across generation flows', () => {
  beforeEach(() => {
    jest.spyOn(Math, 'random').mockReturnValue(0);
  });

  afterEach(() => {
    jest.restoreAllMocks();
  });

  describe('Genre Mix with a region filter', () => {
    it('rejects a title that only a homonym of the qualified artist has', async () => {
      const fake = spotify({ homonymInArtistSearch: false });
      const generators = useCases(lastFm(BRITISH_INDIE), fake);

      const playlist = await britishGenreMix(generators);

      expect(creditedIds(playlist.tracks)).not.toContain(HOMONYM.id);
      expect(titlesOf(playlist.tracks)).toContain('Stuck on the Puzzle');
    });

    it('scopes regional chart resolves to the Spotify artist id, never the MBID', async () => {
      const fake = spotify({ homonymInArtistSearch: false });
      const resolveTrack = jest.spyOn(fake.catalog, 'resolveTrack');
      const generators = useCases(lastFm(BRITISH_INDIE), fake);

      await britishGenreMix(generators);

      const alexTurnerResolves = resolveTrack.mock.calls.filter(
        ([artist]) => artist === 'Alex Turner',
      );
      expect(alexTurnerResolves.length).toBeGreaterThan(0);
      for (const [, , options] of alexTurnerResolves) {
        expect(options?.artistId).toBe(ALEX_TURNER.id);
      }
      expect(
        resolveTrack.mock.calls.some(
          ([, , options]) => options?.artistId === 'mbid-alex-turner',
        ),
      ).toBe(false);
    });

    it.each([false, true])(
      'drops an artist whose Spotify identity is ambiguous (reversed results: %s)',
      async (reverseResults) => {
        const fake = spotify({ homonymInArtistSearch: true, reverseResults });
        const generators = useCases(lastFm(BRITISH_INDIE), fake);

        const playlist = await britishGenreMix(generators);

        expect(creditedIds(playlist.tracks)).not.toContain(HOMONYM.id);
        expect(creditedIds(playlist.tracks)).not.toContain(ALEX_TURNER.id);
        expect(creditedIds(playlist.tracks)).toEqual(
          new Set(bandArtists().map((artist) => artist.id)),
        );
        expect(
          fake.requests.filter((request) =>
            request.includes('track:"Deep Impact"'),
          ),
        ).toEqual([]);
      },
    );

    it('keeps the qualified artist identity for artists without an MBID', async () => {
      const fake = spotify({ homonymInArtistSearch: false });
      const generators = useCases(
        lastFm({
          ...BRITISH_INDIE,
          regionArtists: [{ name: 'Alex Turner' }, { name: 'The Coral' }],
          artistTags: { 'Alex Turner': INDIE_TAGS, 'The Coral': INDIE_TAGS },
          artistCharts: {
            'Alex Turner': MERGED_ALEX_TURNER_CHART,
            'The Coral': ['The Coral Song 1'],
          },
        }),
        fake,
      );

      const playlist = await britishGenreMix(generators);

      expect(creditedIds(playlist.tracks)).not.toContain(HOMONYM.id);
      expect(titlesOf(playlist.tracks)).toContain('Stuck on the Puzzle');
    });

    it('maps two Last.fm homonyms with different MBIDs to Spotify identity by name, not by MBID', async () => {
      const fake = spotify({ homonymInArtistSearch: false });
      const generators = useCases(
        lastFm({
          regionArtists: [
            { name: 'Alex Turner', mbid: 'mbid-arctic' },
            { name: 'Alex Turner', mbid: 'mbid-hardtechno' },
          ],
          artistTags: {
            'mbid-arctic': INDIE_TAGS,
            'mbid-hardtechno': INDIE_TAGS,
          },
          artistCharts: {
            'mbid-arctic': ['Stuck on the Puzzle'],
            'mbid-hardtechno': ['Deep Impact'],
          },
        }),
        fake,
      );

      const playlist = await britishGenreMix(generators);

      expect(creditedIds(playlist.tracks)).toEqual(new Set([ALEX_TURNER.id]));
      expect(titlesOf(playlist.tracks)).not.toContain(DEEP_IMPACT.title);
    });

    it('keeps collaborations credited to the qualified artist', async () => {
      const fake = spotify({ homonymInArtistSearch: false });
      const generators = useCases(lastFm(BRITISH_INDIE), fake);

      const playlist = await britishGenreMix(generators);

      const standing = playlist.tracks.find(
        (track) => track.name === 'Standing Next to Me',
      );
      expect(standing?.artistId.getValue()).toBe(ALEX_TURNER.id);
    });

    it('keeps accented, bilingual and non-Latin artist names', async () => {
      const names = ['Beyonce', 'BoA', 'Кино'];
      const spotifyNames = ['Beyoncé', 'BoA 보아', 'Кино'];
      const fake = createFakeSpotifyCatalog({
        artists: spotifyNames.map((name, i) => ({ id: `sp-${i}`, name })),
        tracks: spotifyNames.map((_, i) => ({
          id: `t-${i}`,
          title: `Hit ${i}`,
          artistIds: [`sp-${i}`],
        })),
      });
      const generators = useCases(
        lastFm({
          regionArtists: names.map((name) => ({ name })),
          artistTags: Object.fromEntries(names.map((n) => [n, INDIE_TAGS])),
          artistCharts: Object.fromEntries(
            names.map((name, i) => [name, [`Hit ${i}`]]),
          ),
        }),
        fake,
      );

      const playlist = await britishGenreMix(generators);

      expect(creditedIds(playlist.tracks)).toEqual(
        new Set(['sp-0', 'sp-1', 'sp-2']),
      );
    });

    it('rejects a non-Latin homonym pair the same way', async () => {
      const fake = createFakeSpotifyCatalog({
        artists: [
          { id: 'sp-kino-band', name: 'Кино' },
          { id: 'sp-kino-dj', name: 'Кино' },
          { id: 'sp-coral', name: 'The Coral' },
        ],
        tracks: [
          { id: 'k1', title: 'Группа крови', artistIds: ['sp-kino-dj'] },
          { id: 'c1', title: 'Dreaming of You', artistIds: ['sp-coral'] },
        ],
      });
      const generators = useCases(
        lastFm({
          regionArtists: [{ name: 'Кино' }, { name: 'The Coral' }],
          artistTags: { Кино: INDIE_TAGS, 'The Coral': INDIE_TAGS },
          artistCharts: {
            Кино: ['Группа крови'],
            'The Coral': ['Dreaming of You'],
          },
        }),
        fake,
      );

      const playlist = await britishGenreMix(generators);

      expect(creditedIds(playlist.tracks)).toEqual(new Set(['sp-coral']));
    });

    it('returns no homonym when discarding leaves too few candidates', async () => {
      const fake = spotify({ homonymInArtistSearch: true });
      const generators = useCases(
        lastFm({
          regionArtists: [{ name: 'Alex Turner', mbid: 'mbid-alex-turner' }],
          artistTags: { 'mbid-alex-turner': INDIE_TAGS },
          artistCharts: { 'mbid-alex-turner': MERGED_ALEX_TURNER_CHART },
        }),
        fake,
      );

      await expect(britishGenreMix(generators)).rejects.toMatchObject({
        code: 'NO_TRACKS_FOUND',
      });
    });

    it('does not reuse a cached name-only resolution of the homonym', async () => {
      const fake = spotify({ homonymInArtistSearch: false });
      await expect(
        fake.catalog.resolveTrack('Alex Turner', 'Deep Impact'),
      ).resolves.toMatchObject({ name: DEEP_IMPACT.title });
      const generators = useCases(lastFm(BRITISH_INDIE), fake);

      const playlist = await britishGenreMix(generators);

      expect(creditedIds(playlist.tracks)).not.toContain(HOMONYM.id);
    });

    it('serves a repeated generation from cache with the same identity guarantees', async () => {
      const fake = spotify({ homonymInArtistSearch: false });
      const generators = useCases(lastFm(BRITISH_INDIE), fake);
      const first = await britishGenreMix(generators);
      const requestsAfterFirst = fake.requests.length;

      const second = await britishGenreMix(generators);

      expect(fake.requests.length).toBe(requestsAfterFirst);
      expect(titlesOf(second.tracks)).toEqual(titlesOf(first.tracks));
      expect(creditedIds(second.tracks)).not.toContain(HOMONYM.id);
    });
  });

  describe('Create with AI', () => {
    it('applies the same identity rule to a British indie rock request', async () => {
      const fake = spotify({ homonymInArtistSearch: false });
      const generators = useCases(lastFm(BRITISH_INDIE), fake);
      const intent: AiIntent = {
        kind: 'genre_mix',
        artists: [],
        genres: ['Indie Rock'],
        seedTracks: [],
        filters: {
          ...emptySelectionFilters(),
          region: 'british',
          releaseRange: null,
        },
        targetTrackCount: 15,
        targetDurationMinutes: null,
        mood: null,
        popularity: null,
        orderMode: 'random',
        excludeArtists: ['Oasis'],
        excludeTracks: [],
        unsupportedConstraints: [],
      };
      const { request } = buildAiExecutionPlan(intent, {
        artists: [],
        genres: [{ id: INDIE_ROCK, name: 'Indie Rock' }],
        track: null,
      });
      if (request.kind !== 'genre_mix') {
        throw new Error('expected a Genre Mix plan');
      }

      const playlist = await generators.genreMix.execute(request);

      expect(creditedIds(playlist.tracks)).not.toContain(HOMONYM.id);
      expect(titlesOf(playlist.tracks)).not.toContain(DEEP_IMPACT.title);
    });
  });

  describe('Genre Mix tag chart (recording-level evidence)', () => {
    const SAME_TITLE: FakeSpotifyTrack = {
      id: 'hiding-hardtechno',
      title: 'Hiding Tonight',
      artistIds: [HOMONYM.id],
    };

    it.each([false, true])(
      'rejects a title two Spotify homonyms share (reversed results: %s)',
      async (reverseResults) => {
        const fake = spotify({
          homonymInArtistSearch: true,
          reverseResults,
          extraTracks: [SAME_TITLE],
        });
        const generators = useCases(
          lastFm({
            tagCharts: {
              [INDIE_ROCK]: [
                ['Alex Turner', 'Hiding Tonight'],
                ['The Coral', 'The Coral Song 1'],
              ],
            },
          }),
          fake,
        );

        const playlist = await britishGenreMix(generators, {}, 2);

        expect(titlesOf(playlist.tracks)).not.toContain('Hiding Tonight');
      },
    );

    it('keeps a recording only one Spotify artist with that name has', async () => {
      const fake = spotify({ homonymInArtistSearch: true });
      const generators = useCases(
        lastFm({
          tagCharts: { [INDIE_ROCK]: [['Alex Turner', 'Stuck on the Puzzle']] },
        }),
        fake,
      );

      const playlist = await britishGenreMix(generators, {}, 1);

      expect(playlist.tracks.map((t) => t.artistId.getValue())).toEqual([
        ALEX_TURNER.id,
      ]);
    });
  });

  describe('Discover Track', () => {
    const SEED: FakeSpotifyTrack = {
      id: 'seed',
      title: 'Seed Song',
      artistIds: ['sp-the-coral'],
    };

    function discoverTrack(
      generators: ReturnType<typeof useCases>,
      targetTrackCount: number,
      seed: FakeSpotifyTrack = SEED,
      seedArtist = 'The Coral',
    ) {
      return generators.discover.execute({
        kind: 'discover_track',
        trackId: seed.id,
        track: {
          id: seed.id,
          name: seed.title,
          artistId: seed.artistIds[0],
          artistName: seedArtist,
        },
        targetTrackCount,
        popularity: PopularityMode.BALANCED,
      });
    }

    it('rejects a homonym track reached through a similar artist chart', async () => {
      const fake = spotify({
        homonymInArtistSearch: false,
        extraTracks: [SEED],
      });
      const generators = useCases(
        lastFm({
          similarArtists: [
            { name: 'Alex Turner', mbid: 'mbid-alex-turner' },
            { name: 'The Cribs' },
            { name: 'Maxïmo Park' },
          ],
          artistCharts: {
            'mbid-alex-turner': MERGED_ALEX_TURNER_CHART,
            'The Cribs': ['The Cribs Song 1', 'The Cribs Song 2'],
            'Maxïmo Park': ['Maxïmo Park Song 1', 'Maxïmo Park Song 2'],
          },
        }),
        fake,
      );

      const playlist = await discoverTrack(generators, 10);

      expect(creditedIds(playlist.tracks)).not.toContain(HOMONYM.id);
      expect(titlesOf(playlist.tracks)).toContain('Stuck on the Puzzle');
    });

    it('fails instead of filling the seed artist share with a homonym', async () => {
      const seed: FakeSpotifyTrack = {
        id: 'seed-am',
        title: 'Hiding Tonight',
        artistIds: [ALEX_TURNER.id],
      };
      const fake = spotify({
        homonymInArtistSearch: false,
        extraTracks: [seed],
      });
      const resolveTrack = jest.spyOn(fake.catalog, 'resolveTrack');
      const generators = useCases(
        lastFm({
          similarTracks: BANDS.map((name) => ({
            name: `${name} Song 1`,
            artistName: name,
          })),
          artistCharts: { 'Alex Turner': ['Deep Impact'] },
        }),
        fake,
      );

      await expect(
        discoverTrack(generators, 4, seed, 'Alex Turner'),
      ).rejects.toMatchObject({ code: 'DISCOVER_RESOLVE_FAILED' });
      expect(resolveTrack).toHaveBeenCalledWith('Alex Turner', 'Deep Impact', {
        artistId: ALEX_TURNER.id,
      });
    });

    it.each([false, true])(
      'rejects a similar track two Spotify homonyms share (reversed results: %s)',
      async (reverseResults) => {
        const fake = spotify({
          homonymInArtistSearch: true,
          reverseResults,
          extraTracks: [
            SEED,
            {
              id: 'hiding-ht',
              title: 'Hiding Tonight',
              artistIds: [HOMONYM.id],
            },
          ],
        });
        const generators = useCases(
          lastFm({
            similarTracks: [
              { name: 'Hiding Tonight', artistName: 'Alex Turner' },
              ...[1, 2].flatMap((n) =>
                ['The Cribs', 'Maxïmo Park'].map((name) => ({
                  name: `${name} Song ${n}`,
                  artistName: name,
                })),
              ),
            ],
          }),
          fake,
        );

        const playlist = await discoverTrack(generators, 5);

        expect(titlesOf(playlist.tracks)).not.toContain('Hiding Tonight');
        expect(playlist.tracks).toHaveLength(4);
      },
    );
  });

  describe('identity search bound per generation', () => {
    const MAX_ARTIST_SEARCHES = 80;

    function ambiguousWorld(genreIds: string[]) {
      const names = Array.from({ length: 250 }, (_, i) => `Act ${i + 1} X`);
      const fake = createFakeSpotifyCatalog({
        artists: names.flatMap((name, i) => [
          { id: `sp-${i}-a`, name },
          { id: `sp-${i}-b`, name },
        ]),
        tracks: [],
      });
      const discovery = lastFm({
        regionArtists: names.map((name) => ({ name })),
        artistTags: Object.fromEntries(
          names.map((name, i) => [
            name,
            [{ name: genreIds[i % genreIds.length], count: 100 }],
          ]),
        ),
        artistCharts: Object.fromEntries(
          names.map((name) => [name, [`${name} Hit`]]),
        ),
      });
      return { fake, generators: useCases(discovery, fake) };
    }

    it.each([
      ['one genre, 50 tracks', [INDIE_ROCK], 50],
      [
        'five genres, 10 tracks each',
        [INDIE_ROCK, 'rock', 'pop', 'jazz', 'blues'],
        10,
      ],
    ])(
      'stays under the cap when every regional artist is ambiguous: %s',
      async (_label, genreIds, tracksPerSeed) => {
        const { fake, generators } = ambiguousWorld(genreIds);

        await expect(
          generators.genreMix.execute({
            kind: 'genre_mix',
            name: '',
            description: '',
            genreIds,
            tracksPerSeed,
            popularity: PopularityMode.BALANCED,
            filters: { ...emptySelectionFilters(), region: 'british' },
          }),
        ).rejects.toMatchObject({ code: 'NO_TRACKS_FOUND' });

        const artistSearches = fake.requests.filter((request) =>
          request.startsWith('search:artist:'),
        );
        expect(artistSearches.length).toBeGreaterThan(0);
        expect(artistSearches.length).toBeLessThanOrEqual(MAX_ARTIST_SEARCHES);
      },
    );
  });

  describe('homonym ordering and Spotify id association', () => {
    const third: FakeSpotifyArtist = {
      id: 'sp-alex-turner-jazz',
      name: 'Alex Turner',
    };
    const homonyms = [ALEX_TURNER, HOMONYM, third];
    const orderings = [
      [0, 1, 2],
      [0, 2, 1],
      [1, 0, 2],
      [1, 2, 0],
      [2, 0, 1],
      [2, 1, 0],
    ].map((order) => [order.join(''), order.map((i) => homonyms[i])] as const);

    function world(artists: readonly FakeSpotifyArtist[]) {
      return createFakeSpotifyCatalog({
        artists: [...artists, ...bandArtists()],
        tracks: [
          ...artists.map((artist) => ({
            id: `shared-${artist.id}`,
            title: 'Shared Title',
            artistIds: [artist.id],
          })),
          ...bandTracks(),
        ],
      });
    }

    it.each(orderings)(
      'credits only the unambiguous artists for artist evidence, order %s',
      async (_label, artists) => {
        const generators = useCases(
          lastFm({
            ...BRITISH_INDIE,
            artistCharts: {
              ...BRITISH_INDIE.artistCharts,
              'mbid-alex-turner': ['Shared Title'],
            },
          }),
          world(artists),
        );

        const playlist = await britishGenreMix(generators);

        expect(
          playlist.tracks
            .map(
              (track) => `${track.id.getValue()}@${track.artistId.getValue()}`,
            )
            .sort(),
        ).toEqual(
          bandTracks()
            .map((track) => `${track.id}@${track.artistIds[0]}`)
            .sort(),
        );
      },
    );

    it.each(orderings)(
      'resolves a shared title to nothing by name and to its owner by id, order %s',
      async (_label, artists) => {
        const { catalog } = world(artists);

        await expect(
          catalog.resolveTrack('Alex Turner', 'Shared Title'),
        ).resolves.toBeNull();
        for (const artist of homonyms) {
          for (let read = 0; read < 2; read += 1) {
            const track = await catalog.resolveTrack(
              'Alex Turner',
              'Shared Title',
              {
                artistId: artist.id,
              },
            );
            expect(track?.id.getValue()).toBe(`shared-${artist.id}`);
            expect(track?.artistId.getValue()).toBe(artist.id);
          }
        }
      },
    );

    it('keeps the qualified artist id on every track through the response DTO', async () => {
      const fake = spotify({ homonymInArtistSearch: false });
      const generators = useCases(lastFm(BRITISH_INDIE), fake);

      for (let run = 0; run < 2; run += 1) {
        const playlist = await britishGenreMix(generators);
        const credited = Object.fromEntries(
          playlist.tracks.map((track) => [
            track.name,
            toTrackResponse(track).artistId,
          ]),
        );

        expect(credited).toMatchObject({
          'Stuck on the Puzzle': ALEX_TURNER.id,
          'Standing Next to Me': ALEX_TURNER.id,
          'The Coral Song 1': 'sp-the-coral',
        });
        expect(Object.values(credited)).not.toContain(MILES_KANE.id);
        expect(Object.values(credited)).not.toContain(HOMONYM.id);
      }
    });

    it('does not scope a regional chart to an artist whose name only starts alike', async () => {
      const fake = createFakeSpotifyCatalog({
        artists: [
          { id: 'sp-duffy-power', name: 'Duffy Power' },
          { id: 'sp-the-coral', name: 'The Coral' },
        ],
        tracks: [
          { id: 'mercy-power', title: 'Mercy', artistIds: ['sp-duffy-power'] },
          {
            id: 'coral-1',
            title: 'Dreaming of You',
            artistIds: ['sp-the-coral'],
          },
        ],
      });
      const resolveTrack = jest.spyOn(fake.catalog, 'resolveTrack');
      const generators = useCases(
        lastFm({
          regionArtists: [{ name: 'Duffy' }, { name: 'The Coral' }],
          artistTags: { Duffy: INDIE_TAGS, 'The Coral': INDIE_TAGS },
          artistCharts: { Duffy: ['Mercy'], 'The Coral': ['Dreaming of You'] },
        }),
        fake,
      );

      await britishGenreMix(generators);

      expect(resolveTrack).toHaveBeenCalledWith(
        'The Coral',
        'Dreaming of You',
        { artistId: 'sp-the-coral' },
      );
      expect(
        resolveTrack.mock.calls.filter(([artist]) => artist === 'Duffy'),
      ).toEqual([]);
    });

    it.each([false, true])(
      'counts a featured credit as ambiguity for a shared title (reversed results: %s)',
      async (reverseResults) => {
        const fake = spotify({
          homonymInArtistSearch: true,
          reverseResults,
          extraTracks: [
            {
              id: 'standing-ht',
              title: 'Standing Next to Me',
              artistIds: [HOMONYM.id],
            },
          ],
        });

        await expect(
          fake.catalog.resolveTrack('Alex Turner', 'Standing Next to Me'),
        ).resolves.toBeNull();
      },
    );

    it('does not adopt a homonym as the Discover seed track', async () => {
      const fake = spotify({
        homonymInArtistSearch: true,
        extraTracks: [
          {
            id: 'same-name-ht',
            title: 'Glass in the Park',
            artistIds: [HOMONYM.id],
          },
        ],
      });
      const generators = useCases(
        lastFm({
          similarTracks: BANDS.flatMap((name) =>
            [1, 2].map((n) => ({
              name: `${name} Song ${n}`,
              artistName: name,
            })),
          ),
        }),
        fake,
      );

      const playlist = await generators.discover.execute({
        kind: 'discover_track',
        trackId: 'glass',
        track: {
          id: 'glass',
          name: 'Glass in the Park',
          artistId: ALEX_TURNER.id,
          artistName: 'Alex Turner',
          uri: 'spotify:track:glass',
        },
        targetTrackCount: 5,
        popularity: PopularityMode.BALANCED,
      });

      expect(playlist.seeds[0]).toMatchObject({
        id: 'glass',
        artistId: ALEX_TURNER.id,
      });
    });
  });

  describe('flows that resolve Spotify identity before charts', () => {
    it('Discover Artist skips an ambiguous similar artist', async () => {
      const fake = spotify({ homonymInArtistSearch: true });
      const generators = useCases(
        lastFm({
          similarArtists: [
            { name: 'Alex Turner', match: 1 },
            { name: 'The Cribs', match: 0.9 },
            { name: 'Maxïmo Park', match: 0.8 },
          ],
          artistCharts: {
            'Alex Turner': MERGED_ALEX_TURNER_CHART,
            'The Cribs': ['The Cribs Song 1', 'The Cribs Song 2'],
            'Maxïmo Park': ['Maxïmo Park Song 1', 'Maxïmo Park Song 2'],
          },
        }),
        fake,
      );

      const playlist = await generators.discover.execute({
        kind: 'discover_artist',
        artistId: 'sp-the-coral',
        artist: { id: 'sp-the-coral', name: 'The Coral' },
        targetTrackCount: 4,
        popularity: PopularityMode.BALANCED,
      });

      expect(creditedIds(playlist.tracks)).not.toContain(HOMONYM.id);
      expect(creditedIds(playlist.tracks)).not.toContain(ALEX_TURNER.id);
    });

    it('Artist Mix keeps the selected Spotify artist despite a merged Last.fm chart', async () => {
      const fake = spotify({ homonymInArtistSearch: true });
      const generators = useCases(
        lastFm({ artistCharts: { 'Alex Turner': MERGED_ALEX_TURNER_CHART } }),
        fake,
      );

      const playlist = await generators.artistMix.execute({
        kind: 'artist_mix',
        artistIds: [ALEX_TURNER.id],
        artists: [{ id: ALEX_TURNER.id, name: 'Alex Turner' }],
        tracksPerSeed: 5,
        popularity: PopularityMode.BALANCED,
      });

      expect(creditedIds(playlist.tracks)).toEqual(new Set([ALEX_TURNER.id]));
    });
  });
});
