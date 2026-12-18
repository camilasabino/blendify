import { Logger } from '@nestjs/common';
import { MAX_ARTISTS, PopularityMode } from '@melofuse/contracts';
import { BusinessRuleError } from '@/domain/errors/business-rule.error';
import {
  DiscoveryProviderError,
  type DiscoveryFailureCategory,
} from '@/domain/errors/discovery-provider.error';
import { seedResolveAttemptLimit } from '@/domain/genre/catalog-resolve';
import type { CatalogProviderPort } from '@/domain/repositories/catalog-provider.port';
import type {
  DiscoveryArtistIdentity,
  DiscoveryCatalogPort,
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
import type { GenerateArtistMixUseCase } from './generate-artist-mix.use-case';
import { GenerateDiscoverPlaylistUseCase } from './generate-discover-playlist.use-case';

const TARGET = 15;
const RESOLVE_LIMIT = seedResolveAttemptLimit(TARGET);

type Seed = { artist: FakeSpotifyArtist; track: FakeSpotifyTrack };

function seedOf(artistName: string, title: string): Seed {
  const artist = spotifyArtist(artistName);
  return { artist, track: spotifyTrack(title, [artist]) };
}

function snapshotOf(seed: Seed) {
  return {
    id: seed.track.id,
    name: seed.track.title,
    artistId: seed.artist.id,
    artistName: seed.artist.name,
  };
}

function spotifyWith(seeds: readonly Seed[] = []) {
  const spotify = createFakeSpotifyCatalog();
  const artistsByName = new Map<string, FakeSpotifyArtist>();
  const published = new Set<string>();
  for (const seed of seeds) {
    artistsByName.set(seed.artist.name, spotify.addArtist(seed.artist));
    published.add(`${seed.artist.name}\u0000${seed.track.title}`);
    spotify.addTrack(seed.track);
  }

  const artist = (name: string): FakeSpotifyArtist => {
    let found = artistsByName.get(name);
    if (!found) {
      found = spotify.addArtist(spotifyArtist(name));
      artistsByName.set(name, found);
    }
    return found;
  };
  const publish = (
    artistName: string,
    title: string,
    coCredits: readonly FakeSpotifyArtist[] = [],
  ) => {
    const key = `${artistName}\u0000${title}`;
    if (!published.has(key)) {
      published.add(key);
      spotify.addTrack(spotifyTrack(title, [artist(artistName), ...coCredits]));
    }
  };

  const client = spotify.catalog;
  const catalog = {
    resolveTrack: jest.fn(client.resolveTrack.bind(client)),
    searchArtists: jest.fn(client.searchArtists.bind(client)),
    searchTracks: jest.fn(client.searchTracks.bind(client)),
    getArtistsByIds: jest.fn(client.getArtistsByIds.bind(client)),
    getTracksByIds: jest.fn(client.getTracksByIds.bind(client)),
  } satisfies CatalogProviderPort;

  return { spotify, catalog, artist, publish };
}

const SEED = seedOf('Sade', 'Smooth Operator');

function knownCandidates(count: number): SimilarTrackCandidate[] {
  return Array.from({ length: count }, (_, index) => ({
    name: `Neighbor Tune ${index}`,
    artistName: `Neighbor ${index % 20}`,
    playcount: ((index * 37) % count) * 1_000,
  }));
}

function rankedNames(candidates: SimilarTrackCandidate[]): string[] {
  return candidates
    .filter((candidate) => candidate.playcount !== undefined)
    .map((candidate, index) => ({ candidate, index }))
    .sort(
      (a, b) =>
        (b.candidate.playcount ?? 0) - (a.candidate.playcount ?? 0) ||
        a.index - b.index,
    )
    .map((entry) => entry.candidate.name);
}

function setup(
  similar: SimilarTrackCandidate[],
  resolves: (trackName: string) => boolean = () => true,
) {
  const { catalog, publish } = spotifyWith([SEED]);
  for (const candidate of similar) {
    if (resolves(candidate.name)) {
      publish(candidate.artistName, candidate.name);
    }
  }
  const { resolveTrack } = catalog;
  const discovery = {
    isConfigured: () => true,
    assertAvailable: jest.fn(),
    getSimilarTracks: jest.fn().mockResolvedValue([
      {
        name: SEED.track.title,
        artistName: SEED.artist.name,
        playcount: 99_999_999,
      },
      ...similar,
    ]),
    getTopTracksForArtist: jest.fn().mockResolvedValue([]),
    getSimilarArtists: jest.fn().mockResolvedValue([]),
  } as unknown as DiscoveryCatalogPort;

  const useCase = new GenerateDiscoverPlaylistUseCase(
    {} as GenerateArtistMixUseCase,
    discovery,
    { forMarket: () => catalog },
    { assertAvailable: jest.fn() },
  );

  const attemptedNames = () =>
    resolveTrack.mock.calls.map(([, trackName]) => trackName);

  return { useCase, resolveTrack, attemptedNames };
}

function execute(
  useCase: GenerateDiscoverPlaylistUseCase,
  popularity: PopularityMode,
) {
  return useCase.execute({
    kind: 'discover_track',
    trackId: SEED.track.id,
    track: snapshotOf(SEED),
    targetTrackCount: TARGET,
    popularity,
  });
}

describe('GenerateDiscoverPlaylistUseCase discover_track familiarity', () => {
  const similar = knownCandidates(100);
  const ranked = rankedNames(similar);

  it('resolves popular candidates only from the upper playcount window', async () => {
    const upper = new Set(ranked.slice(0, 40));
    const context = setup(similar);

    const playlist = await execute(context.useCase, PopularityMode.POPULAR);

    expect(playlist.tracks).toHaveLength(TARGET);
    expect(context.attemptedNames().every((name) => upper.has(name))).toBe(
      true,
    );
  });

  it('resolves rarities candidates only from the lower playcount window', async () => {
    const lower = new Set(ranked.slice(60));
    const context = setup(similar);

    const playlist = await execute(context.useCase, PopularityMode.RARITIES);

    expect(playlist.tracks).toHaveLength(TARGET);
    expect(context.attemptedNames().every((name) => lower.has(name))).toBe(
      true,
    );
  });

  it('does not resolve unknown-playcount candidates as rarities', async () => {
    const mixed: SimilarTrackCandidate[] = [
      ...Array.from({ length: 30 }, (_, index) => ({
        name: `Unknown Tune ${index}`,
        artistName: `Unknown ${index % 10}`,
      })),
      ...knownCandidates(69),
    ];
    const context = setup(mixed);

    await execute(context.useCase, PopularityMode.RARITIES);

    expect(
      context.attemptedNames().some((name) => name.startsWith('Unknown')),
    ).toBe(false);
  });

  it.each(Object.values(PopularityMode))(
    'keeps resolving past misses within the bounded resolve limit in %s mode',
    async (mode) => {
      const context = setup(similar, (name) => Number(name.at(-1)) % 2 === 0);

      const playlist = await execute(context.useCase, mode);

      expect(playlist.tracks).toHaveLength(TARGET);
      expect(context.resolveTrack.mock.calls.length).toBeLessThanOrEqual(
        RESOLVE_LIMIT,
      );
    },
  );

  it.each(Object.values(PopularityMode))(
    'stops resolving once the target is filled in %s mode',
    async (mode) => {
      const context = setup(similar);

      await execute(context.useCase, mode);

      expect(context.resolveTrack).toHaveBeenCalledTimes(TARGET);
    },
  );

  it.each(Object.values(PopularityMode))(
    'excludes the seed track in %s mode',
    async (mode) => {
      const context = setup(similar);

      const playlist = await execute(context.useCase, mode);

      expect(context.attemptedNames()).not.toContain(SEED.track.title);
      expect(
        playlist.tracks.some((track) => track.id.getValue() === SEED.track.id),
      ).toBe(false);
    },
  );

  it('fails once the bounded resolve limit is spent without enough matches', async () => {
    const context = setup(similar, () => false);

    await expect(
      execute(context.useCase, PopularityMode.POPULAR),
    ).rejects.toBeInstanceOf(BusinessRuleError);
    expect(context.resolveTrack).toHaveBeenCalledTimes(RESOLVE_LIMIT);
  });
});

describe('GenerateDiscoverPlaylistUseCase intermediate targets', () => {
  const intermediate = {
    targetTrackCount: 23,
    popularity: PopularityMode.BALANCED,
    orderMode: 'random' as const,
  };

  it('returns exactly the requested track count when the pool can fill it', async () => {
    const context = setup(knownCandidates(80));

    const playlist = await context.useCase.execute({
      kind: 'discover_track',
      trackId: SEED.track.id,
      track: snapshotOf(SEED),
      ...intermediate,
    });

    expect(playlist.tracks).toHaveLength(23);
    expect(playlist.generation).toMatchObject({
      kind: 'discover_track',
      targetTrackCount: 23,
    });
  });

  it('keeps the requested count when fewer similar tracks resolve', async () => {
    const context = setup(
      knownCandidates(8),
      (name) => Number(name.at(-1)) < 6,
    );

    const playlist = await context.useCase.execute({
      kind: 'discover_track',
      trackId: SEED.track.id,
      track: snapshotOf(SEED),
      ...intermediate,
    });

    expect(playlist.tracks).toHaveLength(6);
    expect(playlist.tracks.length).toBeLessThan(23);
    expect(playlist.generation).toMatchObject({
      kind: 'discover_track',
      targetTrackCount: 23,
    });
  });

  it('passes an intermediate artist target through without snapping to a preset', async () => {
    const artistMix = { execute: jest.fn().mockResolvedValue({ kept: true }) };
    const { catalog, artist } = spotifyWith();
    ['Tracey Thorn', 'Everything But The Girl', 'Maxwell'].forEach(artist);
    const sade = artist('Sade');
    const discovery = {
      isConfigured: () => true,
      assertAvailable: jest.fn(),
      getSimilarArtists: jest
        .fn()
        .mockResolvedValue([
          { name: 'Tracey Thorn' },
          { name: 'Everything But The Girl' },
          { name: 'Maxwell' },
        ]),
    };
    const useCase = new GenerateDiscoverPlaylistUseCase(
      artistMix as unknown as GenerateArtistMixUseCase,
      discovery as unknown as DiscoveryCatalogPort,
      { forMarket: () => catalog },
      { assertAvailable: jest.fn() },
    );

    const result = await useCase.execute({
      kind: 'discover_artist',
      artistId: sade.id,
      artist: sade,
      ...intermediate,
    });

    expect(result).toEqual({ kept: true });
    const [mixInput] = artistMix.execute.mock.calls[0] as [
      {
        kind: string;
        maxTracks: number;
        tracksPerSeed: number;
        generation: { kind: string; targetTrackCount: number };
      },
    ];
    expect(mixInput).toMatchObject({
      kind: 'artist_mix',
      maxTracks: 23,
      tracksPerSeed: 8,
      generation: {
        kind: 'discover_artist',
        targetTrackCount: 23,
      },
    });
  });

  it.each([1, 10])(
    'returns exactly %s tracks when the pool can fill that target',
    async (targetTrackCount) => {
      const context = setup(knownCandidates(80));

      const playlist = await context.useCase.execute({
        kind: 'discover_track',
        trackId: SEED.track.id,
        track: snapshotOf(SEED),
        targetTrackCount,
        popularity: PopularityMode.BALANCED,
        orderMode: 'random',
      });

      expect(playlist.tracks).toHaveLength(targetTrackCount);
      expect(playlist.tracks.length).toBeLessThanOrEqual(targetTrackCount);
      expect(playlist.generation).toMatchObject({
        kind: 'discover_track',
        targetTrackCount,
      });
    },
  );

  it('accepts a single resolved neighbor when the target is 1', async () => {
    const context = setup(knownCandidates(1));

    const playlist = await context.useCase.execute({
      kind: 'discover_track',
      trackId: SEED.track.id,
      track: snapshotOf(SEED),
      targetTrackCount: 1,
      popularity: PopularityMode.BALANCED,
      orderMode: 'random',
    });

    expect(playlist.tracks).toHaveLength(1);
    expect(playlist.generation).toMatchObject({ targetTrackCount: 1 });
  });

  it('still rejects a short track pool when the target is above the resolution floor', async () => {
    const context = setup(knownCandidates(8), () => false);

    await expect(
      context.useCase.execute({
        kind: 'discover_track',
        trackId: SEED.track.id,
        track: snapshotOf(SEED),
        targetTrackCount: 10,
        popularity: PopularityMode.BALANCED,
        orderMode: 'random',
      }),
    ).rejects.toBeInstanceOf(BusinessRuleError);
  });

  it('asks the artist mix for exactly one track when the target is 1', async () => {
    const artistMix = { execute: jest.fn().mockResolvedValue({ kept: true }) };
    const { catalog, artist } = spotifyWith();
    ['Tracey Thorn', 'Everything But The Girl', 'Maxwell'].forEach(artist);
    const sade = artist('Sade');
    const discovery = {
      isConfigured: () => true,
      assertAvailable: jest.fn(),
      getSimilarArtists: jest
        .fn()
        .mockResolvedValue([
          { name: 'Tracey Thorn' },
          { name: 'Everything But The Girl' },
          { name: 'Maxwell' },
        ]),
    };
    const useCase = new GenerateDiscoverPlaylistUseCase(
      artistMix as unknown as GenerateArtistMixUseCase,
      discovery as unknown as DiscoveryCatalogPort,
      { forMarket: () => catalog },
      { assertAvailable: jest.fn() },
    );

    await useCase.execute({
      kind: 'discover_artist',
      artistId: sade.id,
      artist: sade,
      targetTrackCount: 1,
      popularity: PopularityMode.BALANCED,
      orderMode: 'random',
    });

    const [mixInput] = artistMix.execute.mock.calls[0] as [
      {
        artistIds: string[];
        maxTracks: number;
        tracksPerSeed: number;
        generation: { kind: string; targetTrackCount: number };
      },
    ];
    expect(mixInput.artistIds).toHaveLength(2);
    expect(mixInput).toMatchObject({
      maxTracks: 1,
      tracksPerSeed: 1,
      generation: {
        kind: 'discover_artist',
        targetTrackCount: 1,
      },
    });
  });
});

describe('GenerateDiscoverPlaylistUseCase discover_artist similarity depth', () => {
  const similar = Array.from({ length: 40 }, (_, index) => ({
    name: `Similar ${index + 1}`,
  }));

  function rankOf(name: string): number {
    return Number(name.replace('Similar ', ''));
  }

  function band(name: string): 'head' | 'middle' | 'tail' {
    const rank = rankOf(name);
    if (rank <= 10) {
      return 'head';
    }
    return rank <= 25 ? 'middle' : 'tail';
  }

  function setupArtistDiscover(
    misses: Set<string> = new Set(),
    homonyms: Set<string> = new Set(),
  ) {
    const artistMix = { execute: jest.fn().mockResolvedValue({ kept: true }) };
    const { spotify, catalog, artist } = spotifyWith();
    for (const { name } of similar) {
      if (misses.has(name)) {
        continue;
      }
      artist(name);
      if (homonyms.has(name)) {
        spotify.addArtist(spotifyArtist(name));
      }
    }
    const sade = artist('Sade');
    const discovery = {
      isConfigured: () => true,
      assertAvailable: jest.fn(),
      getSimilarArtists: jest.fn().mockResolvedValue(similar),
    };
    const useCase = new GenerateDiscoverPlaylistUseCase(
      artistMix as unknown as GenerateArtistMixUseCase,
      discovery as unknown as DiscoveryCatalogPort,
      { forMarket: () => catalog },
      { assertAvailable: jest.fn() },
    );

    const run = async (
      popularity: PopularityMode = PopularityMode.BALANCED,
    ) => {
      await useCase.execute({
        kind: 'discover_artist',
        artistId: sade.id,
        artist: sade,
        targetTrackCount: 50,
        popularity,
        orderMode: 'random',
      });
      const [mixInput] = artistMix.execute.mock.lastCall as [
        { artists: Array<{ name: string }>; popularity: PopularityMode },
      ];
      return mixInput;
    };
    const searched = () =>
      catalog.searchArtists.mock.calls.map(([name]) => name);

    return { run, searched, discovery };
  }

  it('draws a bounded artist set from every similarity band of the 40 candidates', async () => {
    const context = setupArtistDiscover();

    const mixInput = await context.run();

    expect(context.discovery.getSimilarArtists).toHaveBeenCalledWith(
      'Sade',
      40,
    );
    const names = mixInput.artists.map((artist) => artist.name);
    expect(names).toHaveLength(MAX_ARTISTS);
    expect(names).not.toEqual(
      similar.slice(0, MAX_ARTISTS).map((artist) => artist.name),
    );
    const bands = names.map(band);
    const count = (name: string) => bands.filter((b) => b === name).length;
    expect(count('tail')).toBeGreaterThan(0);
    expect(count('middle')).toBeGreaterThan(count('tail'));
    expect(count('head')).toBeGreaterThan(count('middle'));
  });

  it('continues through the diversified order when Spotify misses a candidate', async () => {
    const misses = new Set(['Similar 1', 'Similar 11', 'Similar 26']);
    const context = setupArtistDiscover(misses);

    const mixInput = await context.run();

    const names = mixInput.artists.map((artist) => artist.name);
    expect(names).toHaveLength(MAX_ARTISTS);
    expect(names.some((name) => misses.has(name))).toBe(false);
    expect(context.searched()).toHaveLength(MAX_ARTISTS + misses.size);
    expect(new Set(context.searched().map(band))).toEqual(
      new Set(['head', 'middle', 'tail']),
    );
  });

  it('skips a similar artist with several exact Spotify homonyms', async () => {
    const homonyms = new Set(['Similar 1', 'Similar 11', 'Similar 26']);
    const context = setupArtistDiscover(new Set(), homonyms);

    const mixInput = await context.run();

    const names = mixInput.artists.map((artist) => artist.name);
    expect(names).toHaveLength(MAX_ARTISTS);
    expect(names.some((name) => homonyms.has(name))).toBe(false);
    expect(context.searched()).toHaveLength(MAX_ARTISTS + homonyms.size);
  });

  it('keeps the same artists for every popularity mode and passes it to the mix', async () => {
    const modes = [
      PopularityMode.POPULAR,
      PopularityMode.BALANCED,
      PopularityMode.RARITIES,
    ];
    const results = [];
    for (const mode of modes) {
      results.push(await setupArtistDiscover().run(mode));
    }

    const [first, ...rest] = results.map((input) =>
      input.artists.map((artist) => artist.name),
    );
    for (const names of rest) {
      expect(names).toEqual(first);
    }
    expect(results.map((input) => input.popularity)).toEqual(modes);
  });
});

describe('GenerateDiscoverPlaylistUseCase seed snapshot popularity', () => {
  async function seedPopularity(
    popularity?: number | null,
  ): Promise<number | null | undefined> {
    const { catalog, publish } = spotifyWith();
    for (const candidate of knownCandidates(20)) {
      publish(candidate.artistName, candidate.name);
    }
    const useCase = new GenerateDiscoverPlaylistUseCase(
      {} as GenerateArtistMixUseCase,
      {
        isConfigured: () => true,
        assertAvailable: jest.fn(),
        getSimilarTracks: jest.fn().mockResolvedValue(knownCandidates(20)),
        getTopTracksForArtist: jest.fn().mockResolvedValue([]),
        getSimilarArtists: jest.fn().mockResolvedValue([]),
      } as unknown as DiscoveryCatalogPort,
      { forMarket: () => catalog },
      { assertAvailable: jest.fn() },
    );

    const playlist = await useCase.execute({
      kind: 'discover_track',
      trackId: SEED.track.id,
      track: {
        ...snapshotOf(SEED),
        uri: `spotify:track:${SEED.track.id}`,
        ...(popularity === undefined ? {} : { popularity }),
      },
      targetTrackCount: 10,
      popularity: PopularityMode.BALANCED,
      orderMode: 'random',
    });
    const seed = playlist.seeds[0];
    return seed?.type === 'track' ? seed.popularity : undefined;
  }

  it('keeps a measured snapshot, a real zero, and an omitted snapshot distinct', async () => {
    await expect(seedPopularity(73)).resolves.toBe(73);
    await expect(seedPopularity(0)).resolves.toBe(0);
    await expect(seedPopularity()).resolves.toBeNull();
    await expect(seedPopularity(null)).resolves.toBeNull();
  });
});

describe('GenerateDiscoverPlaylistUseCase seed artist share', () => {
  const BERRA = seedOf('Adrián Berra', 'Un Beso en la Nariz');
  const SERU = seedOf('Serú Girán', 'Seminare');

  type Fixture = {
    seed: Seed;
    similarTracks?: SimilarTrackCandidate[];
    similarArtists?: string[];
    topTracks?: Record<string, number>;
    coCreditSeedArtist?: (title: string) => boolean;
    random?: () => number;
  };

  function discoverCase(fixture: Fixture) {
    const { catalog, artist, publish } = spotifyWith([fixture.seed]);
    for (const candidate of fixture.similarTracks ?? []) {
      publish(
        candidate.artistName,
        candidate.name,
        fixture.coCreditSeedArtist?.(candidate.name)
          ? [fixture.seed.artist]
          : [],
      );
    }
    fixture.similarArtists?.forEach(artist);
    for (const [artistName, count] of Object.entries(fixture.topTracks ?? {})) {
      for (let index = 0; index < count; index += 1) {
        publish(artistName, `${artistName} Hit ${index}`);
      }
    }
    const { resolveTrack } = catalog;
    const getTopTracksForArtist = jest.fn(
      ({ name: artistName }: DiscoveryArtistIdentity) =>
        Promise.resolve(
          Array.from(
            { length: fixture.topTracks?.[artistName] ?? 0 },
            (_, index) => ({
              artistName,
              trackName: `${artistName} Hit ${index}`,
              playcount: 50_000 - index * 1_000,
            }),
          ),
        ),
    );
    const getSimilarArtists = jest
      .fn()
      .mockResolvedValue(
        (fixture.similarArtists ?? []).map((name) => ({ name })),
      );
    const discovery = {
      isConfigured: () => true,
      assertAvailable: jest.fn(),
      getSimilarTracks: jest
        .fn()
        .mockResolvedValue(fixture.similarTracks ?? []),
      getTopTracksForArtist,
      getSimilarArtists,
    } as unknown as DiscoveryCatalogPort;
    const useCase = new GenerateDiscoverPlaylistUseCase(
      {} as GenerateArtistMixUseCase,
      discovery,
      { forMarket: () => catalog },
      { assertAvailable: jest.fn() },
      fixture.random,
    );

    const run = (targetTrackCount = TARGET) =>
      useCase.execute({
        kind: 'discover_track',
        market: 'AR',
        trackId: fixture.seed.track.id,
        track: snapshotOf(fixture.seed),
        targetTrackCount,
        popularity: PopularityMode.BALANCED,
        orderMode: 'random',
      });

    return { run, resolveTrack, getTopTracksForArtist, getSimilarArtists };
  }

  function candidates(artistName: string, count: number, offset = 0) {
    return Array.from({ length: count }, (_, index) => ({
      name: `${artistName} Song ${index + offset}`,
      artistName,
      playcount: 10_000 + index,
    }));
  }

  function neighbors(count: number): SimilarTrackCandidate[] {
    return Array.from({ length: count }, (_, index) => ({
      name: `Neighbor Song ${index}`,
      artistName: `Neighbor ${index}`,
      playcount: 10_000 + index,
    }));
  }

  function seedArtistCount(tracks: readonly Track[], seed: Seed): number {
    return tracks.filter(
      (track) => track.artistId.getValue() === seed.artist.id,
    ).length;
  }

  function rejectionCode(promise: Promise<unknown>) {
    return promise.then(
      () => null,
      (error: BusinessRuleError) => error.code,
    );
  }

  it('fills an empty similar-track answer from similar artists instead of the seed artist', async () => {
    const context = discoverCase({
      seed: BERRA,
      similarArtists: ['Kevin Johansen', 'Jorge Drexler', 'Coti', 'Juanse'],
      topTracks: {
        'Adrián Berra': 20,
        'Kevin Johansen': 8,
        'Jorge Drexler': 8,
        Coti: 8,
        Juanse: 8,
      },
    });

    const playlist = await context.run();

    expect(playlist.tracks).toHaveLength(TARGET);
    expect(seedArtistCount(playlist.tracks, BERRA)).toBe(0);
    expect(
      new Set(playlist.tracks.map((track) => track.artistId.getValue())).size,
    ).toBeGreaterThan(1);
    expect(context.getTopTracksForArtist).not.toHaveBeenCalledWith(
      { name: 'Adrián Berra' },
      expect.any(Number),
    );
  });

  it('rejects a seed-artist-only pool before resolving any track on Spotify', async () => {
    const context = discoverCase({
      seed: BERRA,
      topTracks: { 'Adrián Berra': 20 },
    });

    await expect(rejectionCode(context.run())).resolves.toBe(
      'DISCOVER_NOT_ENOUGH_SIMILAR',
    );
    expect(context.getSimilarArtists).toHaveBeenCalled();
    expect(context.resolveTrack).not.toHaveBeenCalled();
  });

  it('keeps a varied similar-track answer without fallbacks', async () => {
    const context = discoverCase({
      seed: SERU,
      random: () => 0,
      similarTracks: [
        ...candidates('Charly García', 4),
        ...candidates('Luis Alberto Spinetta', 3),
        ...candidates('Sui Generis', 3),
        ...candidates('Pescado Rabioso', 3),
        ...candidates('Fito Páez', 2),
        ...candidates('León Gieco', 2),
        ...candidates('Serú Girán', 3),
      ],
    });

    const playlist = await context.run();

    expect(playlist.tracks).toHaveLength(TARGET);
    expect(
      new Set(playlist.tracks.map((track) => track.artistId.getValue())).size,
    ).toBeGreaterThanOrEqual(6);
    expect(seedArtistCount(playlist.tracks, SERU)).toBe(0);
    expect(context.getSimilarArtists).not.toHaveBeenCalled();
    expect(context.getTopTracksForArtist).not.toHaveBeenCalled();
  });

  it.each([
    { target: 1, related: 1, seed: 5, tracks: 1, fromSeed: 0 },
    { target: 1, related: 0, seed: 5, tracks: null, fromSeed: 0 },
    { target: 3, related: 2, seed: 5, tracks: null, fromSeed: 0 },
    { target: 4, related: 3, seed: 5, tracks: 4, fromSeed: 1 },
    { target: 15, related: 9, seed: 10, tracks: 12, fromSeed: 3 },
    { target: 50, related: 40, seed: 20, tracks: 50, fromSeed: 10 },
    { target: 50, related: 50, seed: 20, tracks: 50, fromSeed: 0 },
  ])(
    'caps seed-artist tracks for target $target with $related related candidate(s)',
    async ({ target, related, seed, tracks, fromSeed }) => {
      const context = discoverCase({
        seed: BERRA,
        similarTracks: [
          ...neighbors(related),
          ...candidates('Adrián Berra', seed),
        ],
        topTracks: { 'Adrián Berra': 0 },
      });

      if (tracks === null) {
        await expect(rejectionCode(context.run(target))).resolves.toBe(
          'DISCOVER_NOT_ENOUGH_SIMILAR',
        );
        return;
      }

      const playlist = await context.run(target);

      expect(playlist.tracks).toHaveLength(tracks);
      expect(seedArtistCount(playlist.tracks, BERRA)).toBe(fromSeed);
    },
  );

  it('counts a Spotify co-credit with the seed artist as the seed artist', async () => {
    const context = discoverCase({
      seed: BERRA,
      similarTracks: neighbors(8),
      coCreditSeedArtist: (title) => Number(title.at(-1)) % 2 === 0,
    });

    const playlist = await context.run(8);

    const coCredited = playlist.tracks.filter((track) =>
      track.artists.some((artist) => artist.id === BERRA.artist.id),
    );
    expect(playlist.tracks).toHaveLength(5);
    expect(coCredited).toHaveLength(1);
  });
});

describe('GenerateDiscoverPlaylistUseCase Last.fm partial failure', () => {
  const SEED_TRACK = seedOf('Soda Stereo', 'De Música Ligera');

  function failure(
    category: DiscoveryFailureCategory,
    operation: string,
    lastFmErrorCode: number | null = category === 'authentication' ? 4 : null,
  ): DiscoveryProviderError {
    return new DiscoveryProviderError({
      operation,
      httpStatus: category === 'authentication' ? 200 : 503,
      lastFmErrorCode,
      category,
      retryable: category === 'provider_server',
    });
  }

  function tracks(count: number, artistName = 'Neighbor') {
    return Array.from({ length: count }, (_, index) => ({
      name: `${artistName} Song ${index}`,
      artistName,
      playcount: 10_000 - index,
    }));
  }

  function discover(options?: {
    similarTracks?: SimilarTrackCandidate[];
    similarArtists?: Array<{ name: string }> | Error;
    topTracks?: Record<string, SimilarTrackCandidate[] | Error>;
    filters?: { excludeLive: true };
    targetTrackCount?: number;
    popularity?: PopularityMode;
  }) {
    const { catalog, artist, publish } = spotifyWith([SEED_TRACK]);
    for (const candidate of options?.similarTracks ?? []) {
      publish(candidate.artistName, candidate.name);
    }
    if (Array.isArray(options?.similarArtists)) {
      options.similarArtists.forEach(({ name }) => artist(name));
    }
    for (const chart of Object.values(options?.topTracks ?? {})) {
      if (Array.isArray(chart)) {
        chart.forEach((track) => publish(track.artistName, track.name));
      }
    }
    const { resolveTrack } = catalog;
    const getSimilarArtists = jest.fn(() => {
      const similarArtists = options?.similarArtists ?? [];
      if (similarArtists instanceof Error) {
        return Promise.reject(similarArtists);
      }
      return Promise.resolve(similarArtists);
    });
    const getTopTracksForArtist = jest.fn(
      ({ name }: DiscoveryArtistIdentity) => {
        const chart = options?.topTracks?.[name];
        if (chart instanceof Error) {
          return Promise.reject(chart);
        }
        return Promise.resolve(
          (chart ?? []).map((track) => ({
            artistName: track.artistName,
            trackName: track.name,
            playcount: track.playcount,
          })),
        );
      },
    );
    const useCase = new GenerateDiscoverPlaylistUseCase(
      {} as GenerateArtistMixUseCase,
      {
        isConfigured: () => true,
        assertAvailable: jest.fn(),
        getSimilarTracks: jest
          .fn()
          .mockImplementation(() =>
            Promise.resolve(options?.similarTracks ?? []),
          ),
        getSimilarArtists,
        getTopTracksForArtist,
      } as unknown as DiscoveryCatalogPort,
      { forMarket: () => catalog },
      { assertAvailable: jest.fn() },
    );

    const run = () =>
      useCase.execute({
        kind: 'discover_track',
        market: 'AR',
        trackId: SEED_TRACK.track.id,
        track: snapshotOf(SEED_TRACK),
        targetTrackCount: options?.targetTrackCount ?? 15,
        popularity: options?.popularity ?? PopularityMode.BALANCED,
        orderMode: 'random',
        ...(options?.filters ? { filters: options.filters } : {}),
      });

    return { run, resolveTrack, getSimilarArtists, getTopTracksForArtist };
  }

  function code(promise: Promise<unknown>) {
    return promise.then(
      () => null,
      (error: BusinessRuleError) => error.code,
    );
  }

  it('fails the generation once Last.fm is rate limited, without further lookups', async () => {
    const context = discover({
      similarTracks: tracks(2),
      similarArtists: failure('rate_limited', 'artist.getSimilar', 29),
      targetTrackCount: 2,
    });

    await expect(code(context.run())).resolves.toBe('DISCOVERY_RATE_LIMITED');

    expect(context.getTopTracksForArtist).not.toHaveBeenCalled();
    expect(context.resolveTrack).not.toHaveBeenCalled();
  });

  it('keeps valid candidates when a later fallback fails', async () => {
    const context = discover({
      similarTracks: [
        { name: SEED_TRACK.track.title, artistName: SEED_TRACK.artist.name },
        { name: 'Crudo', artistName: 'Charly García' },
        { name: 'Crudo', artistName: 'Charly García' },
        {
          name: 'Seguir Viviendo Sin Tu Amor',
          artistName: 'Luis Alberto Spinetta',
        },
        { name: 'Rasguña Las Piedras', artistName: 'Sui Generis' },
        { name: 'Semillero', artistName: 'Soda Stereo' },
      ],
      similarArtists: failure('authentication', 'artist.getSimilar'),
      targetTrackCount: 3,
    });

    const playlist = await context.run();

    expect(playlist.tracks.map((track) => track.name).sort()).toEqual([
      'Crudo',
      'Rasguña Las Piedras',
      'Seguir Viviendo Sin Tu Amor',
    ]);
    expect(playlist.tracks).toHaveLength(3);
    expect(
      playlist.tracks.some(
        (track) => track.id.getValue() === SEED_TRACK.track.id,
      ),
    ).toBe(false);
    expect(playlist.tracks.some((track) => track.name === 'Semillero')).toBe(
      false,
    );
    expect(
      playlist.tracks.every((track) => track.uri.startsWith('spotify:track:')),
    ).toBe(true);
    expect(playlist.generation).toMatchObject({
      kind: 'discover_track',
      targetTrackCount: 3,
    });
    expect(context.resolveTrack).toHaveBeenCalledTimes(3);
    expect(context.getTopTracksForArtist).not.toHaveBeenCalled();
  });

  it('does not relax an exclusion to fill the playlist after a fallback failure', async () => {
    const context = discover({
      similarTracks: [
        { name: 'Crudo', artistName: 'Charly García' },
        {
          name: 'Seguir Viviendo Sin Tu Amor',
          artistName: 'Luis Alberto Spinetta',
        },
        { name: 'Persiana Americana (Live)', artistName: 'Sui Generis' },
      ],
      similarArtists: failure('authentication', 'artist.getSimilar'),
      filters: { excludeLive: true },
      targetTrackCount: 3,
    });

    await expect(code(context.run())).resolves.toBe('DISCOVER_RESOLVE_FAILED');
    expect(context.getTopTracksForArtist).not.toHaveBeenCalled();
  });

  it('continues to the next fallback after a transient failure and still caps the result', async () => {
    const chart = Array.from({ length: 40 }, (_, index) => ({
      name: `Chart Tune ${index}`,
      artistName: 'Charly García',
      playcount: 50_000 - index,
    }));
    const context = discover({
      similarTracks: tracks(3, 'Tail Artist').map((track, index) => ({
        ...track,
        playcount: index,
      })),
      similarArtists: [
        { name: 'Charly García' },
        { name: 'Luis Alberto Spinetta' },
      ],
      topTracks: {
        'Charly García': chart,
        'Luis Alberto Spinetta': failure(
          'provider_server',
          'artist.getTopTracks',
        ),
      },
      popularity: PopularityMode.POPULAR,
      targetTrackCount: 15,
    });

    const playlist = await context.run();

    expect(playlist.tracks).toHaveLength(15);
    expect(playlist.tracks.some((track) => track.name.startsWith('Tail'))).toBe(
      false,
    );
    expect(
      playlist.tracks.some(
        (track) => track.artistName === 'Luis Alberto Spinetta',
      ),
    ).toBe(false);
    expect(context.getTopTracksForArtist).toHaveBeenCalledTimes(2);
  });

  it('reports a total provider failure instead of an empty playlist', async () => {
    const thrown = failure('authentication', 'track.getSimilar');
    const { catalog } = spotifyWith([SEED_TRACK]);
    const { resolveTrack } = catalog;
    const discovery = {
      isConfigured: () => true,
      assertAvailable: jest.fn(),
      getSimilarTracks: jest.fn().mockRejectedValue(thrown),
      getSimilarArtists: jest.fn(),
      getTopTracksForArtist: jest.fn(),
    };
    const useCase = new GenerateDiscoverPlaylistUseCase(
      {} as GenerateArtistMixUseCase,
      discovery as unknown as DiscoveryCatalogPort,
      { forMarket: () => catalog },
      { assertAvailable: jest.fn() },
    );

    await expect(
      code(
        useCase.execute({
          kind: 'discover_track',
          trackId: SEED_TRACK.track.id,
          track: snapshotOf(SEED_TRACK),
          targetTrackCount: 15,
          popularity: PopularityMode.BALANCED,
        }),
      ),
    ).resolves.toBe('LASTFM_SIMILAR_FAILED');
    expect(discovery.getSimilarArtists).not.toHaveBeenCalled();
    expect(discovery.getTopTracksForArtist).not.toHaveBeenCalled();
    expect(resolveTrack).not.toHaveBeenCalled();
  });

  it('keeps a legitimate empty discovery result distinct from a provider failure', async () => {
    const context = discover({ similarTracks: [] });

    await expect(code(context.run())).resolves.toBe(
      'DISCOVER_NOT_ENOUGH_SIMILAR',
    );
    expect(context.resolveTrack).not.toHaveBeenCalled();
  });

  it('fails Discover by Artist on an authentication error and on a real empty answer', async () => {
    const artistMix = { execute: jest.fn() };
    const { catalog, artist } = spotifyWith();
    const soda = artist('Soda Stereo');

    async function run(similar: unknown) {
      const useCase = new GenerateDiscoverPlaylistUseCase(
        artistMix as unknown as GenerateArtistMixUseCase,
        {
          isConfigured: () => true,
          assertAvailable: jest.fn(),
          getSimilarArtists: jest
            .fn()
            .mockImplementation(() =>
              similar instanceof Error
                ? Promise.reject(similar)
                : Promise.resolve(similar),
            ),
        } as unknown as DiscoveryCatalogPort,
        { forMarket: () => catalog },
        { assertAvailable: jest.fn() },
      );
      return code(
        useCase.execute({
          kind: 'discover_artist',
          artistId: soda.id,
          artist: soda,
          targetTrackCount: 15,
          popularity: PopularityMode.BALANCED,
        }),
      );
    }

    await expect(
      run(failure('authentication', 'artist.getSimilar')),
    ).resolves.toBe('LASTFM_SIMILAR_FAILED');
    await expect(run([])).resolves.toBe('DISCOVER_NOT_ENOUGH_SIMILAR');
    await expect(run([{ name: 'Charly García' }])).resolves.toBe(
      'DISCOVER_NOT_ENOUGH_SIMILAR',
    );
    expect(artistMix.execute).not.toHaveBeenCalled();
  });

  it('logs a fallback failure without track names or provider payloads', async () => {
    const warn = jest.spyOn(Logger.prototype, 'warn').mockImplementation();
    const context = discover({
      similarTracks: tracks(3, 'Charly García'),
      similarArtists: failure('authentication', 'artist.getSimilar'),
      targetTrackCount: 3,
    });

    await context.run();

    const logged = warn.mock.calls.map((call) => String(call[0])).join('\n');
    expect(logged).toContain('discover_fallback_failed');
    expect(logged).toContain('"category":"authentication"');
    expect(logged).toContain('"retryable":false');
    expect(logged).not.toContain('Charly');
    expect(logged).not.toContain('Pro Required');
    warn.mockRestore();
  });
});

describe('GenerateDiscoverPlaylistUseCase seed exclusion across spellings', () => {
  const BILINGUAL = seedOf('Kino Кино', 'Blood Type');

  it('never returns the seed track when a candidate spells its artist differently', async () => {
    const { catalog, publish } = spotifyWith([BILINGUAL]);
    const neighbors = Array.from({ length: 6 }, (_, index) => ({
      name: `Neighbor Song ${index}`,
      artistName: `Neighbor ${index}`,
      playcount: 10_000 - index,
    }));
    neighbors.forEach((entry) => publish(entry.artistName, entry.name));
    const useCase = new GenerateDiscoverPlaylistUseCase(
      {} as GenerateArtistMixUseCase,
      {
        isConfigured: () => true,
        assertAvailable: jest.fn(),
        getSimilarTracks: jest.fn().mockResolvedValue([
          {
            name: BILINGUAL.track.title,
            artistName: 'Kino',
            playcount: 20_000,
          },
          ...neighbors,
        ]),
        getSimilarArtists: jest.fn().mockResolvedValue([]),
        getTopTracksForArtist: jest.fn().mockResolvedValue([]),
      } as unknown as DiscoveryCatalogPort,
      { forMarket: () => catalog },
      { assertAvailable: jest.fn() },
    );

    const playlist = await useCase.execute({
      kind: 'discover_track',
      trackId: BILINGUAL.track.id,
      track: snapshotOf(BILINGUAL),
      targetTrackCount: 7,
      popularity: PopularityMode.BALANCED,
    });

    expect(catalog.resolveTrack).toHaveBeenCalledWith(
      'Kino',
      BILINGUAL.track.title,
    );
    expect(playlist.tracks.map((track) => track.id.getValue())).not.toContain(
      BILINGUAL.track.id,
    );
    expect(playlist.tracks).toHaveLength(6);
  });

  it('never counts the seed artist as one of its own similar artists', async () => {
    const artistMix = { execute: jest.fn().mockResolvedValue({ kept: true }) };
    const { catalog, artist } = spotifyWith();
    const seed = artist(BILINGUAL.artist.name);
    const names = ['Alisa', 'Akvarium', 'Zoopark'];
    names.forEach(artist);
    const useCase = new GenerateDiscoverPlaylistUseCase(
      artistMix as unknown as GenerateArtistMixUseCase,
      {
        isConfigured: () => true,
        assertAvailable: jest.fn(),
        getSimilarArtists: jest
          .fn()
          .mockResolvedValue(['Kino', ...names].map((name) => ({ name }))),
      } as unknown as DiscoveryCatalogPort,
      { forMarket: () => catalog },
      { assertAvailable: jest.fn() },
    );

    await useCase.execute({
      kind: 'discover_artist',
      artistId: seed.id,
      artist: seed,
      targetTrackCount: 15,
      popularity: PopularityMode.BALANCED,
    });

    expect(catalog.searchArtists).toHaveBeenCalledWith('Kino', 10);
    const [mixInput] = artistMix.execute.mock.calls[0] as [
      { artistIds: string[] },
    ];
    expect(mixInput.artistIds).not.toContain(seed.id);
    expect(mixInput.artistIds).toHaveLength(3);
  });
});
