import {
  emptySelectionFilters,
  PopularityMode,
  type SelectionFilters,
} from '@melofuse/contracts';
import { AiIntentResolver } from '@/application/services/ai-intent-resolver.service';
import { GenreTrackCatalogService } from '@/application/services/genre-track-catalog.service';
import type { AiIntent } from '@/domain/ai/ai-intent';
import { CatalogUnavailableError } from '@/domain/errors/catalog-unavailable.error';
import { SpotifyProviderError } from '@/domain/errors/spotify-provider.error';
import { CATALOG_MATCH_SEARCH_LIMIT } from '@/domain/repositories/catalog-provider.port';
import type {
  DiscoveryArtistIdentity,
  DiscoveryCatalogPort,
  SimilarArtistCandidate,
  SimilarTrackCandidate,
} from '@/domain/repositories/discovery-catalog.port';
import type { Track } from '@/domain/track/track.entity';
import {
  createFakeSpotifyCatalog,
  type FakeSpotifyArtist,
  type FakeSpotifyTrack,
} from '@/infrastructure/spotify/spotify-catalog.fake.testing';
import { GenerateArtistMixUseCase } from './generate-artist-mix.use-case';
import { GenerateDiscoverPlaylistUseCase } from './generate-discover-playlist.use-case';
import { GenerateGenreMixUseCase } from './generate-genre-mix.use-case';
import { SearchArtistsUseCase } from './search-artists.use-case';

const SONGS = ['Morning Light', 'Night Drive'];

function act(id: string, name: string): FakeSpotifyArtist {
  return { id, name };
}

function songsBy(
  artist: FakeSpotifyArtist,
  titles: readonly string[] = SONGS,
): FakeSpotifyTrack[] {
  return titles.map((title, index) => ({
    id: `${artist.id}-t${index + 1}`,
    title,
    artistIds: [artist.id],
  }));
}

const FILLERS = [
  act('sp-f1', 'Zephyrine'),
  act('sp-f2', 'Quillon'),
  act('sp-f3', 'Vantablue'),
  act('sp-f4', 'Ossuary Choir'),
];
const FILLER_IDS = new Set(FILLERS.map((artist) => artist.id));
const FILLER_TRACKS = FILLERS.flatMap((artist) =>
  songsBy(artist, [`${artist.name} One`, `${artist.name} Two`]),
);
const SEED_ARTIST = act('sp-seed', 'Xylograph');

type LastFmInput = {
  tagArtists?: SimilarArtistCandidate[];
  regionArtists?: SimilarArtistCandidate[];
  artistTags?: Record<string, { name: string; count: number }[]>;
  charts?: Record<string, readonly string[]>;
  tagChart?: Array<[artist: string, title: string]>;
  similarArtists?: SimilarArtistCandidate[];
  similarTracks?: SimilarTrackCandidate[];
};

function lastFm(input: LastFmInput) {
  return {
    isConfigured: () => true,
    assertAvailable: jest.fn(),
    getTopArtistsForTag: jest.fn((tag: string, limit = 50, page = 1) => {
      const all =
        tag === 'british'
          ? (input.regionArtists ?? [])
          : (input.tagArtists ?? []);
      return Promise.resolve(all.slice((page - 1) * limit, page * limit));
    }),
    getTopTagsForArtist: jest.fn((artist: DiscoveryArtistIdentity) =>
      Promise.resolve(input.artistTags?.[artist.name] ?? []),
    ),
    getTopTracksForArtist: jest.fn((artist: DiscoveryArtistIdentity) =>
      Promise.resolve(
        (input.charts?.[artist.name] ?? []).map((trackName, index) => ({
          artistName: artist.name,
          trackName,
          rank: index + 1,
          playcount: 10_000 - index,
        })),
      ),
    ),
    getTopTracksForTag: jest.fn(() =>
      Promise.resolve(
        (input.tagChart ?? []).map(([artistName, trackName], index) => ({
          artistName,
          trackName,
          rank: index + 1,
          playcount: 10_000 - index,
        })),
      ),
    ),
    getSimilarArtists: jest.fn(() =>
      Promise.resolve(input.similarArtists ?? []),
    ),
    getSimilarTracks: jest.fn(() => Promise.resolve(input.similarTracks ?? [])),
  } satisfies DiscoveryCatalogPort;
}

function world(
  artists: readonly FakeSpotifyArtist[],
  tracks: readonly FakeSpotifyTrack[],
  discoveryInput: LastFmInput = {},
) {
  const fake = createFakeSpotifyCatalog({
    artists: [...artists, ...FILLERS, SEED_ARTIST],
    tracks: [...tracks, ...FILLER_TRACKS],
  });
  const catalogs = { forMarket: () => fake.catalog };
  const quota = { assertAvailable: () => undefined };
  const discovery = lastFm(discoveryInput);
  const artistMix = new GenerateArtistMixUseCase(catalogs, quota, discovery);
  return {
    fake,
    discovery,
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
    aiResolver: new AiIntentResolver(catalogs),
    search: new SearchArtistsUseCase(catalogs, discovery),
  };
}

function aiIntent(overrides: Partial<AiIntent>): AiIntent {
  return {
    kind: 'artist_mix',
    artists: [],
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
    ...overrides,
  };
}

async function tracksOrNone(
  run: () => Promise<{ tracks: readonly Track[] }>,
): Promise<readonly Track[]> {
  try {
    return (await run()).tracks;
  } catch (error) {
    expect(error).toMatchObject({ code: 'NO_TRACKS_FOUND' });
    return [];
  }
}

function creditedBesidesFillers(tracks: readonly Track[]): string[] {
  return [
    ...new Set(
      tracks
        .map((track) => track.artistId.getValue())
        .filter((id) => !FILLER_IDS.has(id)),
    ),
  ].sort();
}

function genreMix(
  generators: ReturnType<typeof world>,
  filters: Partial<SelectionFilters> = {},
) {
  return tracksOrNone(() =>
    generators.genreMix.execute({
      kind: 'genre_mix',
      name: '',
      description: '',
      genreIds: ['indie rock'],
      tracksPerSeed: 20,
      popularity: PopularityMode.BALANCED,
      filters: { ...emptySelectionFilters(), ...filters },
    }),
  );
}

type EntryPoint = {
  name: string;
  resolve: (
    artistName: string,
    candidates: readonly FakeSpotifyArtist[],
  ) => Promise<string[]>;
};

const INDIE_TAGS = [{ name: 'indie rock', count: 100 }];

const INFERRED_ENTRY_POINTS: EntryPoint[] = [
  {
    name: 'Genre Mix seed-artist fallback',
    resolve: async (artistName, candidates) => {
      const generators = world(
        candidates,
        candidates.flatMap((artist) => songsBy(artist)),
        { tagArtists: [{ name: artistName }] },
      );
      return creditedBesidesFillers(await genreMix(generators));
    },
  },
  {
    name: 'Genre Mix regional chart',
    resolve: async (artistName, candidates) => {
      const generators = world(
        candidates,
        candidates.flatMap((artist) => songsBy(artist)),
        {
          regionArtists: [{ name: artistName }],
          artistTags: { [artistName]: INDIE_TAGS },
          charts: { [artistName]: SONGS },
        },
      );
      return creditedBesidesFillers(
        await genreMix(generators, { region: 'british' }),
      );
    },
  },
  {
    name: 'Discover Artist similar artists',
    resolve: async (artistName, candidates) => {
      const generators = world(
        candidates,
        candidates.flatMap((artist) => songsBy(artist)),
        {
          similarArtists: [
            { name: artistName, match: 1 },
            ...FILLERS.map((artist) => ({ name: artist.name, match: 0.5 })),
          ],
          charts: {
            [artistName]: SONGS,
            ...Object.fromEntries(
              FILLERS.map((artist) => [
                artist.name,
                [`${artist.name} One`, `${artist.name} Two`],
              ]),
            ),
          },
        },
      );
      const tracks = await tracksOrNone(() =>
        generators.discover.execute({
          kind: 'discover_artist',
          artistId: SEED_ARTIST.id,
          artist: { id: SEED_ARTIST.id, name: SEED_ARTIST.name },
          targetTrackCount: 15,
          popularity: PopularityMode.BALANCED,
        }),
      );
      return creditedBesidesFillers(tracks);
    },
  },
  {
    name: 'Discover Track similar-artist charts',
    resolve: async (artistName, candidates) => {
      const seedTrack = songsBy(SEED_ARTIST, ['Root Song'])[0];
      const generators = world(
        candidates,
        [seedTrack, ...candidates.flatMap((artist) => songsBy(artist))],
        {
          similarArtists: [
            { name: artistName, match: 1 },
            ...FILLERS.map((artist) => ({ name: artist.name, match: 0.5 })),
          ],
          charts: {
            [artistName]: SONGS,
            ...Object.fromEntries(
              FILLERS.map((artist) => [
                artist.name,
                [`${artist.name} One`, `${artist.name} Two`],
              ]),
            ),
          },
        },
      );
      const tracks = await tracksOrNone(() =>
        generators.discover.execute({
          kind: 'discover_track',
          trackId: seedTrack.id,
          track: {
            id: seedTrack.id,
            name: seedTrack.title,
            artistId: SEED_ARTIST.id,
            artistName: SEED_ARTIST.name,
          },
          targetTrackCount: 25,
          popularity: PopularityMode.BALANCED,
        }),
      );
      return creditedBesidesFillers(tracks);
    },
  },
];

const NAMED_ENTRY_POINTS: EntryPoint[] = [
  {
    name: 'Create with AI typed artist',
    resolve: async (artistName, candidates) => {
      const { aiResolver } = world(candidates, []);
      const resolution = await aiResolver.resolve(
        aiIntent({ artists: [artistName] }),
      );
      if (resolution.status === 'not_found') {
        expect(resolution.names).toEqual([artistName]);
        return [];
      }
      return resolution.seeds.artists.map((artist) => artist.id);
    },
  },
  {
    name: 'Artist Mix pending seed',
    resolve: async (artistName, candidates) => {
      const generators = world(
        candidates,
        candidates.flatMap((artist) => songsBy(artist)),
        { charts: Object.fromEntries(candidates.map((a) => [a.name, SONGS])) },
      );
      try {
        const playlist = await generators.artistMix.execute({
          kind: 'artist_mix',
          artistIds: ['pending:1'],
          artists: [{ id: 'pending:1', name: artistName }],
          tracksPerSeed: 2,
          popularity: PopularityMode.BALANCED,
        });
        return creditedBesidesFillers(playlist.tracks);
      } catch (error) {
        expect(error).toMatchObject({ code: 'ARTIST_RESOLVE_FAILED' });
        return [];
      }
    },
  },
  {
    name: 'POST /api/artists/resolve',
    resolve: async (artistName, candidates) => {
      const { search } = world(candidates, []);
      const result = await search.resolveNames([artistName]);
      expect(result.unresolved).toEqual(
        result.artists.length > 0 ? [] : [artistName],
      );
      return result.artists.map((artist) => artist.id);
    },
  },
];

type IdentityCase = {
  label: string;
  query: string;
  candidates: FakeSpotifyArtist[];
  inferred: string[];
  named: string[];
};

function notTheAct(query: string, other: string): IdentityCase {
  return {
    label: `"${query}" when Spotify only returns "${other}"`,
    query,
    candidates: [act('sp-other', other)],
    inferred: [],
    named: [],
  };
}

function theAct(query: string, spotifyName: string): IdentityCase {
  return {
    label: `"${query}" when Spotify returns "${spotifyName}"`,
    query,
    candidates: [act('sp-act', spotifyName)],
    inferred: ['sp-act'],
    named: ['sp-act'],
  };
}

function aliasOf(query: string, spotifyName: string): IdentityCase {
  return {
    label: `"${query}" when Spotify returns the alias "${spotifyName}"`,
    query,
    candidates: [act('sp-act', spotifyName)],
    inferred: [],
    named: ['sp-act'],
  };
}

const IDENTITY_CASES: IdentityCase[] = [
  notTheAct('Duffy', 'Duffy Power'),
  notTheAct('Air', 'Airbourne'),
  notTheAct('Radiohead', 'Radiohead Tribute Band'),
  notTheAct('Muse', 'Museum'),
  notTheAct('Sia', 'Sianna'),
  notTheAct('Björk', 'Björk & Thom Yorke'),
  notTheAct('Кино', 'Кино и Алиса'),
  theAct('Radiohead', 'Radiohead'),
  theAct('Beyonce', 'Beyoncé'),
  theAct('Кино', 'Кино'),
  theAct('BoA', 'BoA 보아'),
  {
    label: 'an exact name ranked behind prefix acts',
    query: 'Duffy',
    candidates: [
      act('sp-power', 'Duffy Power'),
      act('sp-revisited', 'Duffy Revisited'),
      act('sp-tribute', 'Duffy Tribute'),
      act('sp-act', 'Duffy'),
    ],
    inferred: ['sp-act'],
    named: ['sp-act'],
  },
  {
    label: 'two Spotify artists with the same name',
    query: 'Nirvana',
    candidates: [
      act('sp-nirvana-first', 'Nirvana'),
      act('sp-nirvana-second', 'Nirvana'),
    ],
    inferred: [],
    named: ['sp-nirvana-first'],
  },
  aliasOf('Cat Stevens', 'Yusuf / Cat Stevens'),
  {
    label: 'an exact name ranked behind a slash alias',
    query: 'Cat Stevens',
    candidates: [
      act('sp-alias', 'Yusuf / Cat Stevens'),
      act('sp-act', 'Cat Stevens'),
    ],
    inferred: ['sp-act'],
    named: ['sp-act'],
  },
  notTheAct('Drake feat. Rihanna', 'Calvin Harris feat. Rihanna'),
  notTheAct('Drake feat. Rihanna', 'Rihanna'),
];

beforeEach(() => {
  jest.spyOn(Math, 'random').mockReturnValue(0);
});

afterEach(() => {
  jest.restoreAllMocks();
});

describe.each(INFERRED_ENTRY_POINTS)(
  'artist named by provider evidence: $name',
  ({ resolve }) => {
    it.each(IDENTITY_CASES)(
      'credits $inferred for $label',
      async ({ query, candidates, inferred }) => {
        expect(await resolve(query, candidates)).toEqual(inferred);
      },
    );
  },
);

describe.each(NAMED_ENTRY_POINTS)(
  'artist named by the user: $name',
  ({ resolve }) => {
    it.each(IDENTITY_CASES)(
      'resolves $named for $label',
      async ({ query, candidates, named }) => {
        expect(await resolve(query, candidates)).toEqual(named);
      },
    );
  },
);

describe('automatic track resolution', () => {
  const BAND = act('sp-band', 'The Lanterns');

  const titleCases = [
    { wanted: 'Help', found: 'Helping Hand', accepted: false },
    { wanted: 'Angel', found: 'Angela', accepted: false },
    { wanted: 'Help', found: 'Help Me Rhonda', accepted: false },
    { wanted: 'Home', found: 'Home (Reprise)', accepted: false },
    { wanted: 'Home', found: 'Home - Part 2', accepted: false },
    { wanted: 'Help', found: 'Help', accepted: true },
    { wanted: 'Help', found: 'Help!', accepted: true },
    { wanted: 'Help', found: 'Help - Remastered 2009', accepted: true },
    { wanted: 'Help', found: 'Help (Live at Wembley)', accepted: true },
    { wanted: 'Help', found: 'Help (feat. Someone)', accepted: true },
  ];

  describe.each(titleCases)(
    '"$wanted" against "$found"',
    ({ wanted, found, accepted }) => {
      const spotifyTracks = songsBy(BAND, [found]);
      const expected = accepted ? [found] : [];

      it(`Genre Mix tag chart yields ${JSON.stringify(expected)}`, async () => {
        const generators = world([BAND], spotifyTracks, {
          tagChart: [[BAND.name, wanted]],
        });

        const tracks = await genreMix(generators);

        expect(tracks.map((track) => track.name)).toEqual(expected);
      });

      it(`Discover Track similar tracks yields ${JSON.stringify(expected)}`, async () => {
        const seedTrack = songsBy(SEED_ARTIST, ['Root Song'])[0];
        const generators = world([BAND], [seedTrack, ...spotifyTracks], {
          similarTracks: [
            { name: wanted, artistName: BAND.name },
            ...FILLERS.flatMap((artist) => [
              { name: `${artist.name} One`, artistName: artist.name },
              { name: `${artist.name} Two`, artistName: artist.name },
            ]),
          ],
        });

        const playlist = await generators.discover.execute({
          kind: 'discover_track',
          trackId: seedTrack.id,
          track: {
            id: seedTrack.id,
            name: seedTrack.title,
            artistId: SEED_ARTIST.id,
            artistName: SEED_ARTIST.name,
          },
          targetTrackCount: 25,
          popularity: PopularityMode.BALANCED,
        });

        expect(
          playlist.tracks
            .filter((track) => track.artistId.getValue() === BAND.id)
            .map((track) => track.name),
        ).toEqual(expected);
      });

      it(`Create with AI seed track ${accepted ? 'resolves' : 'is not found'}`, async () => {
        const { aiResolver } = world([BAND], spotifyTracks);

        const resolution = await aiResolver.resolve(
          aiIntent({
            kind: 'discover_track',
            seedTracks: [{ title: wanted, artist: BAND.name }],
          }),
        );

        expect(resolution).toMatchObject(
          accepted
            ? { status: 'resolved', seeds: { track: { name: found } } }
            : { status: 'not_found', seedType: 'track' },
        );
      });
    },
  );

  it('prefers the exact title over a version ranked first', async () => {
    const { fake } = world(
      [BAND],
      songsBy(BAND, ['Help - Remastered 2009', 'Help']),
    );

    await expect(
      fake.catalog.resolveTrack(BAND.name, 'Help'),
    ).resolves.toMatchObject({ name: 'Help' });
  });

  it.each([
    ['unscoped', undefined],
    ['scoped to the artist', { artistId: BAND.id }],
  ])(
    'resolves nothing when only a prefix title exists (%s)',
    async (_label, options) => {
      const { fake } = world([BAND], songsBy(BAND, ['Helping Hand']));

      await expect(
        fake.catalog.resolveTrack(BAND.name, 'Help', options),
      ).resolves.toBeNull();
    },
  );

  it('does not let a homonym with a mid-word prefix title block the real song', async () => {
    const homonym = act('sp-band-homonym', BAND.name);
    const { fake } = world(
      [BAND, homonym],
      [...songsBy(BAND, ['Help']), ...songsBy(homonym, ['Helping Hand'])],
    );

    await expect(
      fake.catalog.resolveTrack(BAND.name, 'Help'),
    ).resolves.toMatchObject({ artistName: BAND.name, name: 'Help' });
  });

  it.each(['Help - Acoustic Sketch', 'Help - Original Mix', 'Help Me'])(
    'still treats a homonym holding "%s" as ambiguous',
    async (title) => {
      const homonym = act('sp-band-homonym', BAND.name);
      const { fake } = world(
        [BAND, homonym],
        [...songsBy(BAND, ['Help']), ...songsBy(homonym, [title])],
      );

      await expect(
        fake.catalog.resolveTrack(BAND.name, 'Help'),
      ).resolves.toBeNull();
    },
  );
});

describe('references selected by Spotify id', () => {
  const chosen = act('sp-nirvana-chosen', 'Nirvana');
  const famous = act('sp-nirvana-famous', 'Nirvana');

  it.each([
    ['with a client snapshot', [{ id: chosen.id, name: chosen.name }]],
    ['without a client snapshot', undefined],
  ])('Artist Mix keeps the selected homonym %s', async (_label, snapshots) => {
    const generators = world(
      [famous, chosen],
      [...songsBy(famous), ...songsBy(chosen, ['Rainbow Chaser', 'Pentecost'])],
      { charts: { Nirvana: [...SONGS, 'Rainbow Chaser', 'Pentecost'] } },
    );

    const playlist = await generators.artistMix.execute({
      kind: 'artist_mix',
      artistIds: [chosen.id],
      artists: snapshots,
      tracksPerSeed: 4,
      popularity: PopularityMode.BALANCED,
    });

    expect(creditedBesidesFillers(playlist.tracks)).toEqual([chosen.id]);
    expect(
      generators.fake.requests.filter((request) =>
        request.startsWith('search:artist:Nirvana'),
      ),
    ).toEqual([]);
  });

  it.each([
    ['with client snapshots', true],
    ['without client snapshots', false],
  ])(
    'Artist Mix honors two selected homonyms side by side %s',
    async (_label, withSnapshots) => {
      const other = act('sp-nirvana-unselected', 'Nirvana');
      const chosenSongs = ['Rainbow Chaser', 'Pentecost', 'Sunday Morning'];
      const famousSongs = ['Lithium', 'Breed', 'Sunday Morning'];
      const otherSongs = ['Black Flower', 'Orange and Blue'];
      const generators = world(
        [famous, chosen, other],
        [
          ...songsBy(other, otherSongs),
          ...songsBy(famous, famousSongs),
          ...songsBy(chosen, chosenSongs),
        ],
        {
          charts: {
            Nirvana: [
              ...new Set([...otherSongs, ...famousSongs, ...chosenSongs]),
            ],
          },
        },
      );

      const playlist = await generators.artistMix.execute({
        kind: 'artist_mix',
        artistIds: [chosen.id, famous.id],
        artists: withSnapshots
          ? [chosen, famous].map(({ id, name }) => ({ id, name }))
          : undefined,
        tracksPerSeed: 3,
        popularity: PopularityMode.BALANCED,
      });

      expect(
        playlist.tracks
          .map((track) => `${track.artistId.getValue()}:${track.name}`)
          .sort(),
      ).toEqual(
        [
          ...chosenSongs.map((title) => `${chosen.id}:${title}`),
          ...famousSongs.map((title) => `${famous.id}:${title}`),
        ].sort(),
      );
      expect(playlist.seeds.map((seed) => seed.id)).toEqual([
        chosen.id,
        famous.id,
      ]);
    },
  );

  it('a homonym dropped from More like can still be used by selecting its id', async () => {
    const generators = world(
      [famous, chosen],
      [...songsBy(famous), ...songsBy(chosen, ['Rainbow Chaser', 'Pentecost'])],
      { charts: { Nirvana: [...SONGS, 'Rainbow Chaser', 'Pentecost'] } },
    );

    await expect(
      generators.search.resolveSuggestedNames(['Nirvana']),
    ).resolves.toEqual({ artists: [], unresolved: ['Nirvana'] });

    const playlist = await generators.artistMix.execute({
      kind: 'artist_mix',
      artistIds: [chosen.id],
      artists: [{ id: chosen.id, name: chosen.name }],
      tracksPerSeed: 4,
      popularity: PopularityMode.BALANCED,
    });

    expect(creditedBesidesFillers(playlist.tracks)).toEqual([chosen.id]);
  });

  it('Discover Artist fails instead of replacing an unloadable seed id with a same-name artist', async () => {
    const generators = world([famous], songsBy(famous), {
      similarArtists: FILLERS.map((artist) => ({
        name: artist.name,
        match: 0.5,
      })),
      charts: Object.fromEntries(
        FILLERS.map((artist) => [
          artist.name,
          [`${artist.name} One`, `${artist.name} Two`],
        ]),
      ),
    });
    jest
      .spyOn(generators.fake.catalog, 'getArtistsByIds')
      .mockResolvedValue([]);

    await expect(
      generators.discover.execute({
        kind: 'discover_artist',
        artistId: chosen.id,
        artist: { id: chosen.id, name: chosen.name },
        targetTrackCount: 10,
        popularity: PopularityMode.BALANCED,
      }),
    ).rejects.toMatchObject({ code: 'ARTIST_RESOLVE_FAILED' });
  });

  describe('Discover Track seed', () => {
    const selectedId = 'sp-help-original';
    const otherVersions = Array.from(
      { length: CATALOG_MATCH_SEARCH_LIMIT },
      (_, index) => ({
        id: `sp-help-remaster-${index}`,
        title: `Help - Remastered ${2000 + index}`,
        artistIds: [chosen.id],
      }),
    );
    const selected = {
      id: selectedId,
      title: 'Help',
      artistIds: [chosen.id],
    };

    function selection(uri: string | undefined, catalogTracks = [selected]) {
      const generators = world([chosen], [...otherVersions, ...catalogTracks], {
        similarTracks: FILLERS.flatMap((artist) => [
          { name: `${artist.name} One`, artistName: artist.name },
          { name: `${artist.name} Two`, artistName: artist.name },
        ]),
      });
      const run = () =>
        generators.discover.execute({
          kind: 'discover_track',
          trackId: selectedId,
          track: {
            id: selectedId,
            name: 'Help',
            artistId: chosen.id,
            artistName: chosen.name,
            uri,
          },
          targetTrackCount: 8,
          popularity: PopularityMode.BALANCED,
        });
      return { ...generators, run };
    }

    it('keeps the selected track id from a selection URI without looking it up', async () => {
      const { run, fake } = selection(`spotify:track:${selectedId}`, []);

      const playlist = await run();

      expect(playlist.seeds[0]).toMatchObject({ id: selectedId, name: 'Help' });
      expect(fake.requests).not.toContain(`tracks:${selectedId}`);
    });

    it.each([
      ['no URI, as in a reused saved recipe', undefined],
      ['an empty URI', ''],
      ['the URI of another version', 'spotify:track:sp-help-remaster-0'],
    ])(
      'looks the selected track id up instead of matching a version by name, given %s',
      async (_label, uri) => {
        const { run } = selection(uri);

        const playlist = await run();

        expect(playlist.seeds).toHaveLength(1);
        expect(playlist.seeds[0]).toMatchObject({
          id: selectedId,
          name: 'Help',
        });
      },
    );

    it('fails when the selected track id no longer exists, even if other versions do', async () => {
      const { run, fake } = selection(undefined, []);
      jest.spyOn(fake.catalog, 'getTracksByIds').mockRejectedValue(
        new SpotifyProviderError('SPOTIFY_REQUEST_REJECTED', {
          operation: 'getTrack',
          category: 'rejected',
          status: 404,
        }),
      );

      await expect(run()).rejects.toMatchObject({
        code: 'TRACK_RESOLVE_FAILED',
      });
    });

    it('fails when the id lookup answers with a different track id', async () => {
      const { run, fake } = selection(undefined);
      const [replacement] = await fake.catalog.getTracksByIds([
        otherVersions[0].id,
      ]);
      jest
        .spyOn(fake.catalog, 'getTracksByIds')
        .mockResolvedValue([replacement]);

      await expect(run()).rejects.toMatchObject({
        code: 'TRACK_RESOLVE_FAILED',
      });
    });

    it.each([
      [
        'an outage',
        new SpotifyProviderError('SPOTIFY_UNAVAILABLE', {
          operation: 'getTrack',
          category: 'upstream_error',
          status: 503,
        }),
      ],
      [
        'a rejected request other than not found',
        new SpotifyProviderError('SPOTIFY_REQUEST_REJECTED', {
          operation: 'getTrack',
          category: 'rejected',
          status: 400,
        }),
      ],
      ['catalog unavailability', new CatalogUnavailableError()],
    ])('does not report %s as a missing track', async (_label, failure) => {
      const { run, fake } = selection(undefined);
      jest.spyOn(fake.catalog, 'getTracksByIds').mockRejectedValue(failure);

      await expect(run()).rejects.toBe(failure);
    });
  });
});

describe('interactive search', () => {
  it('returns prefix acts and homonyms unfiltered for the user to choose', async () => {
    const candidates = [
      act('sp-power', 'Duffy Power'),
      act('sp-duffy-a', 'Duffy'),
      act('sp-duffy-b', 'Duffy'),
    ];
    const { search } = world(candidates, []);

    const artists = await search.execute({ query: 'Duffy' });

    expect(artists.map((artist) => artist.id)).toEqual([
      'sp-power',
      'sp-duffy-a',
      'sp-duffy-b',
    ]);
  });
});
