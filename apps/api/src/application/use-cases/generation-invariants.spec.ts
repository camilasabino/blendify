import {
  emptySelectionFilters,
  PopularityMode,
  type SelectionFilters,
} from '@melofuse/contracts';
import { GenreTrackCatalogService } from '@/application/services/genre-track-catalog.service';
import { exclusionMatcher } from '@/domain/ai/ai-track-selection';
import {
  MAX_GENRES,
  MAX_TRACKS,
  maxTracksPerSeedForCount,
} from '@/domain/constants';
import { GENRE_MIX_MAX_TRACKS_PER_ARTIST } from '@/domain/genre/genre-generation.constants';
import type {
  DiscoveryArtistIdentity,
  DiscoveryCatalogPort,
  SimilarArtistCandidate,
  SimilarTrackCandidate,
} from '@/domain/repositories/discovery-catalog.port';
import type { RandomSource } from '@/domain/services/random-source';
import type { Track } from '@/domain/track/track.entity';
import {
  createFakeSpotifyCatalog,
  type FakeSpotifyArtist,
  type FakeSpotifyTrack,
} from '@/infrastructure/spotify/spotify-catalog.fake.testing';
import { GenerateArtistMixUseCase } from './generate-artist-mix.use-case';
import { GenerateDiscoverPlaylistUseCase } from './generate-discover-playlist.use-case';
import { GenerateGenreMixUseCase } from './generate-genre-mix.use-case';

const FIXED_SEEDS = Array.from({ length: 120 }, (_, index) => index + 1);
const ROTATING_SEED = Number(
  process.env.INVARIANTS_SEED ?? Math.floor(Math.random() * 1_000_000_000),
);
const SEEDS = [...FIXED_SEEDS, ROTATING_SEED];

function mulberry32(seed: number): RandomSource {
  let state = seed;
  return () => {
    state = (state + 0x6d2b79f5) | 0;
    let t = Math.imul(state ^ (state >>> 15), 1 | state);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

const NAMES = [
  'Alder',
  'Birch',
  'Cedar',
  'Dogwood',
  'Elm',
  'Fir',
  'Ginkgo',
  'Hazel',
  'Ironwood',
  'Juniper',
  'Kapok',
  'Larch',
];
const WORDS = [
  'Amber',
  'Basalt',
  'Copper',
  'Dune',
  'Ember',
  'Flint',
  'Glacier',
  'Harbor',
  'Iris',
  'Jasper',
  'Kestrel',
  'Lagoon',
];
const VERSIONS = [
  ' - Live',
  ' - Remastered 2011',
  ' - Radio Edit',
  ' (Acoustic)',
  ' (feat. Guest)',
];
const MODES = [
  PopularityMode.POPULAR,
  PopularityMode.BALANCED,
  PopularityMode.RARITIES,
];

type Kind = 'plain' | 'prefix-only' | 'homonyms' | 'missing';

type Act = {
  lastFmName: string;
  kind: Kind;
  /** The Spotify artist a generated track may be credited to, if any. */
  id: string | null;
  songs: string[];
};

type World = {
  acts: Act[];
  artists: FakeSpotifyArtist[];
  tracks: FakeSpotifyTrack[];
  charts: Record<string, string[]>;
};

function buildWorld(random: RandomSource, actCount: number): World {
  const int = (min: number, max: number) =>
    min + Math.floor(random() * (max - min + 1));
  const acts: Act[] = [];
  const artists: FakeSpotifyArtist[] = [];
  const tracks: FakeSpotifyTrack[] = [];
  const charts: Record<string, string[]> = {};
  let nextId = 0;

  const addArtist = (name: string, titles: readonly string[]): string => {
    const id = `sp${(nextId += 1)}`;
    artists.push({ id, name });
    for (const title of titles) {
      tracks.push({ id: `tr${(nextId += 1)}`, title, artistIds: [id] });
    }
    return id;
  };

  for (let index = 0; index < actCount; index += 1) {
    const name = NAMES[index];
    const songCount = int(1, 6);
    const songs = Array.from(
      { length: songCount },
      (_, song) => `${WORDS[(index + song) % WORDS.length]} ${name}`,
    );
    const titles = songs.flatMap((song) =>
      random() < 0.35
        ? [song, song + VERSIONS[int(0, VERSIONS.length - 1)]]
        : [song],
    );
    charts[name] = titles;

    const roll = random();
    if (roll < 0.55) {
      acts.push({
        lastFmName: name,
        kind: 'plain',
        id: addArtist(name, titles),
        songs,
      });
    } else if (roll < 0.75) {
      addArtist(`${name} Tribute Band`, titles);
      acts.push({ lastFmName: name, kind: 'prefix-only', id: null, songs });
    } else if (roll < 0.9) {
      addArtist(name, titles);
      addArtist(name, titles);
      acts.push({ lastFmName: name, kind: 'homonyms', id: null, songs });
    } else {
      acts.push({ lastFmName: name, kind: 'missing', id: null, songs });
    }
  }

  return { acts, artists, tracks, charts };
}

type LastFmAnswers = {
  tagArtists?: SimilarArtistCandidate[];
  tagChart?: Array<{ artistName: string; trackName: string }>;
  similarArtists?: SimilarArtistCandidate[];
  similarTracks?: SimilarTrackCandidate[];
};

function lastFm(world: World, answers: LastFmAnswers): DiscoveryCatalogPort {
  return {
    isConfigured: () => true,
    assertAvailable: jest.fn(),
    getTopArtistsForTag: (_tag, limit = 50, page = 1) =>
      Promise.resolve(
        (answers.tagArtists ?? []).slice((page - 1) * limit, page * limit),
      ),
    getTopTagsForArtist: () => Promise.resolve([]),
    getTopTracksForArtist: (artist: DiscoveryArtistIdentity) =>
      Promise.resolve(
        (world.charts[artist.name] ?? []).map((trackName, index) => ({
          artistName: artist.name,
          trackName,
          rank: index + 1,
          playcount: 10_000 - index,
        })),
      ),
    getTopTracksForTag: () =>
      Promise.resolve(
        (answers.tagChart ?? []).map((entry, index) => ({
          ...entry,
          rank: index + 1,
          playcount: 10_000 - index,
        })),
      ),
    getSimilarArtists: () => Promise.resolve(answers.similarArtists ?? []),
    getSimilarTracks: () => Promise.resolve(answers.similarTracks ?? []),
  };
}

function generators(
  world: Pick<World, 'artists' | 'tracks'>,
  discovery: DiscoveryCatalogPort,
  random: RandomSource,
) {
  const fake = createFakeSpotifyCatalog({
    artists: world.artists,
    tracks: world.tracks,
  });
  const catalogs = { forMarket: () => fake.catalog };
  const quota = { assertAvailable: () => undefined };
  const artistMix = new GenerateArtistMixUseCase(
    catalogs,
    quota,
    discovery,
    random,
  );
  return {
    artistMix,
    genreMix: new GenerateGenreMixUseCase(
      catalogs,
      new GenreTrackCatalogService(discovery, quota, random),
      random,
    ),
    discover: new GenerateDiscoverPlaylistUseCase(
      artistMix,
      discovery,
      catalogs,
      quota,
      random,
    ),
  };
}

const LEGITIMATE_EMPTY_OUTCOMES = new Set([
  'NO_TRACKS_FOUND',
  'DISCOVER_NOT_ENOUGH_SIMILAR',
  'DISCOVER_RESOLVE_FAILED',
]);

async function outcome(
  run: () => Promise<{ tracks: readonly Track[] }>,
): Promise<readonly Track[]> {
  try {
    return (await run()).tracks;
  } catch (error) {
    const code = (error as { code?: string }).code;
    if (!code || !LEGITIMATE_EMPTY_OUTCOMES.has(code)) {
      throw error;
    }
    return [];
  }
}

function songKey(track: Track): string {
  const base = VERSIONS.reduce(
    (name, version) => name.replace(version, ''),
    track.name,
  );
  return `${track.artistId.getValue()}::${base}`;
}

function duplicates(values: readonly string[]): string[] {
  return values.filter((value, index) => values.indexOf(value) !== index);
}

function violations(
  tracks: readonly Track[],
  allowedArtistIds: ReadonlySet<string>,
  maxTracks: number,
) {
  return {
    overBudget: Math.max(0, tracks.length - maxTracks),
    duplicateIds: duplicates(tracks.map((track) => track.id.getValue())),
    duplicateSongs: duplicates(tracks.map(songKey)),
    foreignCredits: tracks
      .filter((track) => !allowedArtistIds.has(track.artistId.getValue()))
      .map((track) => `${track.artistName} [${track.artistId.getValue()}]`),
  };
}

const NO_VIOLATIONS = {
  overBudget: 0,
  duplicateIds: [],
  duplicateSongs: [],
  foreignCredits: [],
};

function creditableIds(world: World): Set<string> {
  return new Set(
    world.acts.flatMap((act) => (act.id === null ? [] : [act.id])),
  );
}

function genreMixRequest(
  tracksPerSeed: number,
  popularity: PopularityMode,
  filters: Partial<SelectionFilters> = {},
) {
  return {
    kind: 'genre_mix' as const,
    name: '',
    description: '',
    genreIds: ['indie rock'],
    tracksPerSeed,
    popularity,
    filters: { ...emptySelectionFilters(), ...filters },
  };
}

describe(`generation invariants (rotating seed: INVARIANTS_SEED=${ROTATING_SEED})`, () => {
  describe.each(SEEDS)('seed %i', (seed) => {
    const draw = () => {
      const random = mulberry32(seed);
      const int = (min: number, max: number) =>
        min + Math.floor(random() * (max - min + 1));
      return {
        random,
        int,
        world: buildWorld(random, int(5, NAMES.length)),
        popularity: MODES[int(0, MODES.length - 1)],
      };
    };

    it('Artist Mix only returns songs of the selected ids, once each', async () => {
      const { random, int, world, popularity } = draw();
      const selected = [...creditableIds(world)];
      if (selected.length === 0) {
        return;
      }
      const snapshots = selected.map((id) => ({
        id,
        name: world.artists.find((artist) => artist.id === id)!.name,
      }));
      const decoys = snapshots.map(({ name }, index) => ({
        id: `decoy${index}`,
        name,
      }));
      const decoyTracks = decoys.flatMap(({ id, name }, index) =>
        world.charts[name].map((title, song) => ({
          id: `decoy${index}-t${song}`,
          title,
          artistIds: [id],
        })),
      );
      const tracksPerSeed = int(1, maxTracksPerSeedForCount(selected.length));

      const { artistMix } = generators(
        {
          artists: [...decoys, ...world.artists],
          tracks: [...decoyTracks, ...world.tracks],
        },
        lastFm(world, {}),
        random,
      );
      const tracks = await outcome(() =>
        artistMix.execute({
          kind: 'artist_mix',
          artistIds: selected,
          artists: snapshots,
          tracksPerSeed,
          popularity,
        }),
      );

      expect(
        violations(
          tracks,
          new Set(selected),
          Math.min(MAX_TRACKS, selected.length * tracksPerSeed),
        ),
      ).toEqual(NO_VIOLATIONS);
    });

    it('Genre Mix only credits unambiguous same-name artists, within the per-artist cap', async () => {
      const { random, int, world, popularity } = draw();
      const tracksPerSeed = int(1, 30);
      const { genreMix } = generators(
        world,
        lastFm(world, {
          tagArtists: world.acts.map((act) => ({ name: act.lastFmName })),
        }),
        random,
      );

      const tracks = await outcome(() =>
        genreMix.execute(genreMixRequest(tracksPerSeed, popularity)),
      );

      expect(violations(tracks, creditableIds(world), tracksPerSeed)).toEqual(
        NO_VIOLATIONS,
      );
      const perArtist = new Map<string, number>();
      for (const track of tracks) {
        const id = track.artistId.getValue();
        perArtist.set(id, (perArtist.get(id) ?? 0) + 1);
      }
      expect(Math.max(0, ...perArtist.values())).toBeLessThanOrEqual(
        GENRE_MIX_MAX_TRACKS_PER_ARTIST,
      );
    });

    it('Discover Artist only credits unambiguous same-name artists, never the seed', async () => {
      const { random, int, world, popularity } = draw();
      const seedArtist = { id: 'sp-seed', name: 'Xylograph' };
      const targetTrackCount = int(5, MAX_TRACKS);
      const { discover } = generators(
        {
          artists: [seedArtist, ...world.artists],
          tracks: [
            ...world.tracks,
            { id: 'tr-seed', title: 'Root Song', artistIds: [seedArtist.id] },
          ],
        },
        lastFm(world, {
          similarArtists: world.acts.map((act, index) => ({
            name: act.lastFmName,
            match: 1 - index / 100,
          })),
        }),
        random,
      );

      let tracks: readonly Track[] = [];
      try {
        tracks = await outcome(() =>
          discover.execute({
            kind: 'discover_artist',
            artistId: seedArtist.id,
            artist: seedArtist,
            targetTrackCount,
            popularity,
          }),
        );
      } catch (error) {
        expect(error).toMatchObject({ code: 'DISCOVER_RESOLVE_FAILED' });
        expect(creditableIds(world).size).toBeLessThan(2);
      }

      expect(
        violations(tracks, creditableIds(world), targetTrackCount),
      ).toEqual(NO_VIOLATIONS);
    });

    it('Discover Track excludes the seed song and keeps the seed artist within its share', async () => {
      const { random, int, world, popularity } = draw();
      const seedArtist = { id: 'sp-seed', name: 'Xylograph' };
      const seedSongs = Array.from(
        { length: int(1, 8) },
        (_, index) => `${WORDS[index]} Xylograph`,
      );
      const seedTracks = [
        { id: 'tr-seed', title: 'Root Song', artistIds: [seedArtist.id] },
        {
          id: 'tr-seed-remaster',
          title: 'Root Song - Remastered 2011',
          artistIds: [seedArtist.id],
        },
        ...seedSongs.map((title, index) => ({
          id: `tr-seed-${index}`,
          title,
          artistIds: [seedArtist.id],
        })),
      ];
      const targetTrackCount = int(5, MAX_TRACKS);
      const { discover } = generators(
        {
          artists: [seedArtist, ...world.artists],
          tracks: [...seedTracks, ...world.tracks],
        },
        lastFm(world, {
          similarTracks: [
            {
              name: 'Root Song - Remastered 2011',
              artistName: seedArtist.name,
            },
            ...seedSongs.map((name) => ({ name, artistName: seedArtist.name })),
          ],
          similarArtists: world.acts.map((act) => ({ name: act.lastFmName })),
        }),
        random,
      );

      const tracks = await outcome(() =>
        discover.execute({
          kind: 'discover_track',
          trackId: 'tr-seed',
          track: {
            id: 'tr-seed',
            name: 'Root Song',
            artistId: seedArtist.id,
            artistName: seedArtist.name,
          },
          targetTrackCount,
          popularity,
        }),
      );

      expect(
        violations(
          tracks,
          new Set([...creditableIds(world), seedArtist.id]),
          targetTrackCount,
        ),
      ).toEqual(NO_VIOLATIONS);
      expect(
        tracks.filter((track) => track.name.startsWith('Root Song')),
      ).toEqual([]);
      const fromSeedArtist = tracks.filter(
        (track) => track.artistId.getValue() === seedArtist.id,
      ).length;
      expect(fromSeedArtist).toBeLessThanOrEqual(
        Math.floor((tracks.length - fromSeedArtist) / 3),
      );
    });

    it('applies Create with AI exclusions to the final playlist', async () => {
      const { random, world, popularity } = draw();
      const credited = world.acts.filter((act) => act.id !== null);
      if (credited.length < 2) {
        return;
      }
      const bannedArtist = credited[0].lastFmName;
      const bannedSong = credited[1].songs[0];
      const isExcluded = exclusionMatcher({
        artists: [bannedArtist],
        tracks: [{ title: bannedSong, artist: null }],
      });
      const { genreMix } = generators(
        world,
        lastFm(world, {
          tagArtists: world.acts.map((act) => ({ name: act.lastFmName })),
          tagChart: credited.flatMap((act) =>
            world.charts[act.lastFmName].map((trackName) => ({
              artistName: act.lastFmName,
              trackName,
            })),
          ),
        }),
        random,
      );

      const tracks = await outcome(() =>
        genreMix.execute(genreMixRequest(30, popularity), {
          acceptTrack: (track) => !isExcluded(track),
        }),
      );

      expect(
        tracks
          .filter(
            (track) =>
              track.artistName === bannedArtist ||
              track.name.startsWith(bannedSong),
          )
          .map((track) => `${track.artistName}: ${track.name}`),
      ).toEqual([]);
    });

    it('applies the live-version filter to the final playlist', async () => {
      const { random, world, popularity } = draw();
      const { genreMix } = generators(
        world,
        lastFm(world, {
          tagArtists: world.acts.map((act) => ({ name: act.lastFmName })),
        }),
        random,
      );

      const tracks = await outcome(() =>
        genreMix.execute(
          genreMixRequest(30, popularity, { excludeLive: true }),
        ),
      );

      expect(
        tracks
          .filter((track) => track.name.endsWith(' - Live'))
          .map((track) => track.name),
      ).toEqual([]);
    });

    it('is reproducible for the same catalog and the same draws', async () => {
      const run = () => {
        const { random, world, popularity } = draw();
        const { genreMix } = generators(
          world,
          lastFm(world, {
            tagArtists: world.acts.map((act) => ({ name: act.lastFmName })),
          }),
          random,
        );
        return outcome(() => genreMix.execute(genreMixRequest(20, popularity)));
      };

      const first = await run();
      const second = await run();

      expect(second.map((track) => track.id.getValue())).toEqual(
        first.map((track) => track.id.getValue()),
      );
    });
  });
});

describe('requested quantity', () => {
  function catalogOf(acts: number, songsPerAct: number) {
    const artists = NAMES.slice(0, acts).map((name, index) => ({
      id: `sp-act-${index}`,
      name,
    }));
    const charts: Record<string, string[]> = {};
    const tracks = artists.flatMap(({ id, name }) => {
      const titles = Array.from(
        { length: songsPerAct },
        (_, song) => `${name} Number ${String.fromCharCode(65 + song)}`,
      );
      charts[name] = titles;
      return titles.map((title, song) => ({
        id: `${id}-t${song}`,
        title,
        artistIds: [id],
      }));
    });
    return { acts: [], artists, tracks, charts } satisfies World;
  }

  function artistMixOf(seedCount: number, tracksPerSeed: number) {
    const world = catalogOf(seedCount, 20);
    const { artistMix } = generators(world, lastFm(world, {}), mulberry32(7));
    return artistMix.execute({
      kind: 'artist_mix',
      artistIds: world.artists.map((artist) => artist.id),
      artists: world.artists,
      tracksPerSeed,
      popularity: PopularityMode.BALANCED,
    });
  }

  it.each([3, 4, 6, 7, 9, 11, 12])(
    'Artist Mix with %i seeds accepts floor(50 / seeds) tracks per seed and delivers them',
    async (seedCount) => {
      const tracksPerSeed = Math.min(20, Math.floor(MAX_TRACKS / seedCount));

      const playlist = await artistMixOf(seedCount, tracksPerSeed);

      expect(playlist.tracks).toHaveLength(seedCount * tracksPerSeed);
      const perArtist = new Map<string, number>();
      for (const track of playlist.tracks) {
        const id = track.artistId.getValue();
        perArtist.set(id, (perArtist.get(id) ?? 0) + 1);
      }
      expect(new Set(perArtist.values())).toEqual(new Set([tracksPerSeed]));
    },
  );

  it.each([3, 4, 6, 7, 9, 11, 12])(
    'Artist Mix with %i seeds rejects one track per seed over the cap',
    async (seedCount) => {
      await expect(
        artistMixOf(seedCount, Math.floor(MAX_TRACKS / seedCount) + 1),
      ).rejects.toMatchObject({ code: 'TRACK_BUDGET_EXCEEDED' });
    },
  );

  it.each([2, 3, MAX_GENRES])(
    'Genre Mix with %i genres rejects one track per genre over the cap',
    async (genreCount) => {
      const world = catalogOf(1, 1);
      const { genreMix } = generators(world, lastFm(world, {}), mulberry32(7));
      const genreIds = ['indie rock', 'jazz', 'soul', 'blues', 'funk'].slice(
        0,
        genreCount,
      );

      await expect(
        genreMix.execute({
          ...genreMixRequest(
            Math.floor(MAX_TRACKS / genreCount) + 1,
            PopularityMode.BALANCED,
          ),
          genreIds,
        }),
      ).rejects.toMatchObject({ code: 'TRACK_BUDGET_EXCEEDED' });
    },
  );

  it('Genre Mix spreads a satisfiable request across artists before repeating one', async () => {
    const world = catalogOf(10, 6);
    const { genreMix } = generators(
      world,
      lastFm(world, {
        tagArtists: world.artists.map(({ name }) => ({ name })),
      }),
      mulberry32(11),
    );

    const playlist = await genreMix.execute(
      genreMixRequest(10, PopularityMode.BALANCED),
    );

    expect(playlist.tracks).toHaveLength(10);
    expect(
      new Set(playlist.tracks.map((track) => track.artistId.getValue())).size,
    ).toBeGreaterThanOrEqual(4);
  });

  it('returns what exists, not a prefix act, when the request cannot be filled', async () => {
    const real = { id: 'sp-real', name: 'Alder' };
    const tribute = { id: 'sp-tribute', name: 'Birch Tribute Band' };
    const world: World = {
      acts: [],
      artists: [real, tribute],
      charts: {},
      tracks: [
        { id: 'r1', title: 'Amber', artistIds: [real.id] },
        { id: 'r2', title: 'Basalt', artistIds: [real.id] },
        ...WORDS.map((word, index) => ({
          id: `x${index}`,
          title: `${word} Cover`,
          artistIds: [tribute.id],
        })),
      ],
    };
    const { genreMix } = generators(
      world,
      lastFm(world, { tagArtists: [{ name: 'Alder' }, { name: 'Birch' }] }),
      mulberry32(3),
    );

    const playlist = await genreMix.execute(
      genreMixRequest(12, PopularityMode.BALANCED),
    );

    expect(playlist.tracks.map((track) => track.id.getValue()).sort()).toEqual([
      'r1',
      'r2',
    ]);
  });
});
