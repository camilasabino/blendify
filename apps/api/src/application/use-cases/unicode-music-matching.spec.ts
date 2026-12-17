import { AiIntentResolver } from '@/application/services/ai-intent-resolver.service';
import { exclusionMatcher } from '@/domain/ai/ai-track-selection';
import type { AiIntent } from '@/domain/ai/ai-intent';
import { Track } from '@/domain/track/track.entity';
import { ArtistId } from '@/domain/value-objects/artist-id.vo';
import { TrackId } from '@/domain/value-objects/track-id.vo';
import { PopularityMode } from '@melofuse/contracts';
import { createWorld, type World } from './generation-harness.testing';

function spotifyAnswersArtistSearch(world: World, names: readonly string[]) {
  const items = names.map((name) =>
    world.spotify.artistJson(world.artist(name)),
  );
  world.spotify.on(
    (request) => request.path === '/search' && request.params.type === 'artist',
    { body: { artists: { items } } },
  );
}

describe('Mix with non-Latin titles', () => {
  it.each([
    ['Japanese', 'YOASOBI', ['夜に駆ける', '群青', '怪物', 'アイドル', '祝福']],
    [
      'Korean',
      '아이유',
      ['밤편지', '좋은 날', '팔레트', '너랑 나', '금요일에 만나요'],
    ],
    [
      'Cyrillic',
      'Кино',
      ['Группа крови', 'Перемен', 'Кукушка', 'Пачка сигарет', 'Война'],
    ],
  ])('keeps every %s track of one artist', async (_label, name, chart) => {
    const world = createWorld({ artistCharts: { [name]: chart } });

    const playlist = await world.artistMix.execute({
      kind: 'artist_mix',
      artistIds: [world.artistId(name)],
      artists: [world.snapshot(name)],
      tracksPerSeed: 5,
      popularity: PopularityMode.BALANCED,
    });

    expect(playlist.tracks.map((track) => track.name).sort()).toEqual(
      [...chart].sort(),
    );
    expect(
      new Set(playlist.tracks.map((track) => track.artistId.getValue())),
    ).toEqual(new Set([world.artistId(name)]));
  });
});

describe('Mix with a pending artist', () => {
  const execute = (world: World, name: string) =>
    world.artistMix.execute({
      kind: 'artist_mix',
      artistIds: ['pending:1'],
      artists: [{ id: 'pending:1', name }],
      tracksPerSeed: 1,
      popularity: PopularityMode.BALANCED,
    });

  it.each(['Кино', 'Radiohead', '!!!'])(
    'fails instead of generating from an unrelated artist for %s',
    async (name) => {
      const world = createWorld();
      spotifyAnswersArtistSearch(world, ['Алиса']);

      await expect(execute(world, name)).rejects.toMatchObject({
        code: 'ARTIST_RESOLVE_FAILED',
      });
      expect(world.catalog.searchArtists).toHaveBeenCalled();
      expect(world.resolveTrack).not.toHaveBeenCalled();
    },
  );

  it('generates from the valid match when it is not the first hit', async () => {
    const world = createWorld({ artistCharts: { Кино: ['Перемен'] } });
    spotifyAnswersArtistSearch(world, ['Алиса', 'Кино']);

    const playlist = await execute(world, 'Кино');

    expect(playlist.tracks.map((track) => track.artistId.getValue())).toEqual([
      world.artistId('Кино'),
    ]);
  });
});

describe('Discover with non-Latin names', () => {
  const similar = ['Алиса', 'ДДТ', 'Аквариум', 'Пикник', 'Агата Кристи'];

  it('keeps non-Latin similar artists for a non-Latin seed artist', async () => {
    const world = createWorld({
      artists: ['Кино'],
      similarArtists: ['Кино', ...similar],
      artistCharts: Object.fromEntries(
        similar.map((name) => [name, [`${name} один`, `${name} два`]]),
      ),
    });

    const playlist = await world.discover.execute({
      kind: 'discover_artist',
      artistId: world.artistId('Кино'),
      artist: world.snapshot('Кино'),
      targetTrackCount: 5,
      popularity: PopularityMode.BALANCED,
    });

    expect(world.catalog.searchArtists).not.toHaveBeenCalledWith(
      'Кино',
      expect.anything(),
    );
    expect(playlist.tracks).toHaveLength(5);
    expect(
      playlist.tracks.every((track) => similar.includes(track.artistName)),
    ).toBe(true);
  });

  it('keeps distinct non-Latin candidates for a non-Latin seed track', async () => {
    const world = createWorld({
      similarTracks: similar.map((artistName) => ({
        artistName,
        name: `${artistName} песня`,
      })),
    });
    const seed = world.trackSnapshot('Кино', 'Группа крови');

    const playlist = await world.discover.execute({
      kind: 'discover_track',
      trackId: seed.id,
      track: seed,
      targetTrackCount: 5,
      popularity: PopularityMode.BALANCED,
    });

    expect(playlist.tracks.map((track) => track.artistName).sort()).toEqual(
      [...similar].sort(),
    );
  });
});

describe('Create with AI with non-Latin names', () => {
  function intent(overrides: Partial<AiIntent>): AiIntent {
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

  function resolverFor(world: World) {
    return new AiIntentResolver({ forMarket: () => world.catalog });
  }

  function entity(artistName: string, title: string): Track {
    return Track.create({
      id: TrackId.create('unused-track-id'),
      name: title,
      artistId: ArtistId.create('unused-artist-id'),
      artistName,
      durationMs: 200_000,
      popularity: 50,
      uri: 'spotify:track:unused-track-id',
    });
  }

  it.each(['Кино', '坂本龍一', '새소년', '!!!'])(
    'resolves the seed artist %s',
    async (name) => {
      const world = createWorld();
      spotifyAnswersArtistSearch(world, ['Radiohead', name]);

      await expect(
        resolverFor(world).resolve(intent({ artists: [name] })),
      ).resolves.toMatchObject({
        status: 'resolved',
        seeds: { artists: [{ id: world.artistId(name), name }] },
      });
    },
  );

  it('does not resolve a Latin seed artist to an artist in another script', async () => {
    const world = createWorld();
    spotifyAnswersArtistSearch(world, ['Кино']);

    await expect(
      resolverFor(world).resolve(intent({ artists: ['Radiohead'] })),
    ).resolves.toEqual({
      status: 'not_found',
      seedType: 'artist',
      names: ['Radiohead'],
    });
  });

  it('resolves a title-only seed track to that title', async () => {
    const world = createWorld();
    const other = world.track('Алиса', 'Трасса Е');
    const wanted = world.track('Кино', 'Группа крови');
    world.spotify.on((request) => request.params.type === 'track', {
      body: {
        tracks: { items: [other, wanted].map(world.spotify.trackJson) },
      },
    });

    await expect(
      resolverFor(world).resolve(
        intent({
          kind: 'discover_track',
          seedTracks: [{ title: 'Группа крови', artist: null }],
        }),
      ),
    ).resolves.toMatchObject({
      status: 'resolved',
      seeds: { track: { id: wanted.id } },
    });
  });

  it('excludes only the named non-Latin track', () => {
    const isExcluded = exclusionMatcher({
      artists: [],
      tracks: [{ title: 'Группа крови', artist: null }],
    });

    expect(isExcluded(entity('Кино', 'Группа крови'))).toBe(true);
    expect(isExcluded(entity('Кино', 'Перемен'))).toBe(false);
    expect(isExcluded(entity('YOASOBI', '群青'))).toBe(false);
  });

  it.each(['Кино', '坂本龍一', '새소년', '!!!'])(
    'applies an exclusion of the artist %s',
    (name) => {
      const isExcluded = exclusionMatcher({ artists: [name], tracks: [] });

      expect(isExcluded(entity(name, 'Song'))).toBe(true);
      expect(isExcluded(entity('Алиса', 'Song'))).toBe(false);
    },
  );
});
