import { AiIntentResolver } from '@/application/services/ai-intent-resolver.service';
import { exclusionMatcher } from '@/domain/ai/ai-track-selection';
import { Artist } from '@/domain/artist/artist.entity';
import type { AiIntent } from '@/domain/ai/ai-intent';
import { Track } from '@/domain/track/track.entity';
import { ArtistId } from '@/domain/value-objects/artist-id.vo';
import { TrackId } from '@/domain/value-objects/track-id.vo';
import { PopularityMode } from '@melofuse/contracts';
import { createWorld } from './generation-world.testing';

function idOf(value: string): string {
  return Buffer.from(value, 'utf8').toString('hex');
}

function makeArtist(name: string): Artist {
  return Artist.create({ id: ArtistId.create(idOf(name)), name });
}

function makeTrack(artistName: string, title: string): Track {
  const id = idOf(`${artistName}\u0000${title}`);
  return Track.create({
    id: TrackId.create(id),
    name: title,
    artistId: ArtistId.create(idOf(artistName)),
    artistName,
    durationMs: 200_000,
    popularity: 50,
    uri: `spotify:track:${id}`,
  });
}

function world(input: Parameters<typeof createWorld>[0]) {
  const created = createWorld(input);
  created.resolveTrack.mockImplementation((artistName, title) =>
    Promise.resolve(makeTrack(artistName, title)),
  );
  created.catalog.searchArtists.mockImplementation((name) =>
    Promise.resolve([makeArtist(name)]),
  );
  return created;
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
    const { artistMix } = world({ artistCharts: { [name]: chart } });

    const playlist = await artistMix.execute({
      kind: 'artist_mix',
      artistIds: [idOf(name)],
      artists: [{ id: idOf(name), name }],
      tracksPerSeed: 5,
      popularity: PopularityMode.BALANCED,
    });

    expect(playlist.tracks.map((track) => track.name).sort()).toEqual(
      [...chart].sort(),
    );
  });
});

describe('Mix with a pending artist', () => {
  const execute = (
    artistMix: ReturnType<typeof world>['artistMix'],
    name: string,
  ) =>
    artistMix.execute({
      kind: 'artist_mix',
      artistIds: ['pending:1'],
      artists: [{ id: 'pending:1', name }],
      tracksPerSeed: 1,
      popularity: PopularityMode.BALANCED,
    });

  it.each(['Кино', 'Radiohead', '!!!'])(
    'fails instead of generating from an unrelated artist for %s',
    async (name) => {
      const { artistMix, catalog, resolveTrack } = world({});
      catalog.searchArtists.mockResolvedValue([makeArtist('Алиса')]);

      await expect(execute(artistMix, name)).rejects.toMatchObject({
        code: 'ARTIST_RESOLVE_FAILED',
      });
      expect(resolveTrack).not.toHaveBeenCalled();
    },
  );

  it('generates from the valid match when it is not the first hit', async () => {
    const { artistMix, catalog } = world({
      artistCharts: { Кино: ['Перемен'] },
    });
    catalog.searchArtists.mockResolvedValue([
      makeArtist('Алиса'),
      makeArtist('Кино'),
    ]);

    const playlist = await execute(artistMix, 'Кино');

    expect(playlist.tracks.map((track) => track.artistName)).toEqual(['Кино']);
  });
});

describe('Discover with non-Latin names', () => {
  const similar = ['Алиса', 'ДДТ', 'Аквариум', 'Пикник', 'Агата Кристи'];

  it('keeps non-Latin similar artists for a non-Latin seed artist', async () => {
    const { discover, catalog } = world({
      similarArtists: ['Кино', ...similar],
      artistCharts: Object.fromEntries(
        similar.map((name) => [name, [`${name} один`, `${name} два`]]),
      ),
    });
    catalog.getArtistsByIds.mockResolvedValue([makeArtist('Кино')]);

    const playlist = await discover.execute({
      kind: 'discover_artist',
      artistId: idOf('Кино'),
      artist: { id: idOf('Кино'), name: 'Кино' },
      targetTrackCount: 5,
      popularity: PopularityMode.BALANCED,
    });

    expect(catalog.searchArtists).not.toHaveBeenCalledWith(
      'Кино',
      expect.anything(),
    );
    expect(playlist.tracks).toHaveLength(5);
    expect(
      playlist.tracks.every((track) => similar.includes(track.artistName)),
    ).toBe(true);
  });

  it('keeps distinct non-Latin candidates for a non-Latin seed track', async () => {
    const seed = makeTrack('Кино', 'Группа крови');
    const { discover, catalog } = world({
      similarTracks: similar.map((artistName) => ({
        artistName,
        name: `${artistName} песня`,
      })),
    });
    catalog.searchTracks.mockResolvedValue([seed]);

    const playlist = await discover.execute({
      kind: 'discover_track',
      trackId: seed.id.getValue(),
      track: {
        id: seed.id.getValue(),
        name: seed.name,
        artistId: seed.artistId.getValue(),
        artistName: seed.artistName,
      },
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

  function resolverFor(input: { artists?: Artist[]; tracks?: Track[] }) {
    const { catalog } = createWorld({});
    catalog.searchArtists.mockResolvedValue(input.artists ?? []);
    catalog.searchTracks.mockResolvedValue(input.tracks ?? []);
    return new AiIntentResolver({ forMarket: () => catalog });
  }

  it.each(['Кино', '坂本龍一', '새소년', '!!!'])(
    'resolves the seed artist %s',
    async (name) => {
      const resolver = resolverFor({
        artists: [makeArtist('Radiohead'), makeArtist(name)],
      });

      await expect(
        resolver.resolve(intent({ artists: [name] })),
      ).resolves.toMatchObject({
        status: 'resolved',
        seeds: { artists: [{ id: idOf(name), name }] },
      });
    },
  );

  it('does not resolve a Latin seed artist to an artist in another script', async () => {
    const resolver = resolverFor({ artists: [makeArtist('Кино')] });

    await expect(
      resolver.resolve(intent({ artists: ['Radiohead'] })),
    ).resolves.toEqual({
      status: 'not_found',
      seedType: 'artist',
      names: ['Radiohead'],
    });
  });

  it('resolves a title-only seed track to that title', async () => {
    const wanted = makeTrack('Кино', 'Группа крови');
    const resolver = resolverFor({
      tracks: [makeTrack('Алиса', 'Трасса Е'), wanted],
    });

    await expect(
      resolver.resolve(
        intent({
          kind: 'discover_track',
          seedTracks: [{ title: 'Группа крови', artist: null }],
        }),
      ),
    ).resolves.toMatchObject({
      status: 'resolved',
      seeds: { track: { id: wanted.id.getValue() } },
    });
  });

  it('excludes only the named non-Latin track', () => {
    const isExcluded = exclusionMatcher({
      artists: [],
      tracks: [{ title: 'Группа крови', artist: null }],
    });

    expect(isExcluded(makeTrack('Кино', 'Группа крови'))).toBe(true);
    expect(isExcluded(makeTrack('Кино', 'Перемен'))).toBe(false);
    expect(isExcluded(makeTrack('YOASOBI', '群青'))).toBe(false);
  });

  it.each(['Кино', '坂本龍一', '새소년', '!!!'])(
    'applies an exclusion of the artist %s',
    (name) => {
      const isExcluded = exclusionMatcher({ artists: [name], tracks: [] });

      expect(isExcluded(makeTrack(name, 'Song'))).toBe(true);
      expect(isExcluded(makeTrack('Алиса', 'Song'))).toBe(false);
    },
  );
});
