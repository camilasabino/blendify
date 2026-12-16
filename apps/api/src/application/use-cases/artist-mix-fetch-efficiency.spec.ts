import { PopularityMode } from '@melofuse/contracts';
import type { Track } from '@/domain/track/track.entity';
import {
  artistSnapshot,
  createWorld,
  titles,
  versionKeys,
  type WorldInput,
} from './generation-world.testing';

const ARTISTS = ['Alpha', 'Bravo', 'Charlie'];
const TRACKS_PER_SEED = 10;

function charts(counts: number[]): Record<string, string[]> {
  return Object.fromEntries(
    ARTISTS.map((name, index) => [name, titles(name, counts[index] ?? 0)]),
  );
}

async function generate(
  input: WorldInput,
  options?: { acceptTrack?: (track: Track) => boolean; artists?: string[] },
) {
  const world = createWorld(input);
  const artists = options?.artists ?? ARTISTS;
  const playlist = await world.artistMix.execute(
    {
      kind: 'artist_mix',
      artistIds: artists.map((name) => artistSnapshot(name).id),
      artists: artists.map(artistSnapshot),
      tracksPerSeed: TRACKS_PER_SEED,
      popularity: PopularityMode.BALANCED,
    },
    { acceptTrack: options?.acceptTrack },
  );

  return {
    tracks: playlist.tracks,
    perArtist: artists.map(
      (name) =>
        playlist.tracks.filter((track) => track.artistName === name).length,
    ),
    resolves: world.resolveTrack.mock.calls.length,
    searches: world.catalog.searchTracks.mock.calls.length,
  };
}

describe('Artist Mix fetch efficiency', () => {
  beforeEach(() => {
    jest.spyOn(Math, 'random').mockReturnValue(0.999999);
  });

  afterEach(() => {
    jest.restoreAllMocks();
  });

  describe('when every artist can fill its own share', () => {
    it('resolves only the requested tracks', async () => {
      const result = await generate({ artistCharts: charts([50, 50, 50]) });

      expect(result.perArtist).toEqual([10, 10, 10]);
      expect(result.resolves).toBe(30);
      expect(result.searches).toBe(0);
    });

    it('spends one extra resolution per matching miss', async () => {
      const result = await generate({
        artistCharts: charts([50, 50, 50]),
        unresolvable: new Set(['Bravo Song 4']),
      });

      expect(result.perArtist).toEqual([10, 10, 10]);
      expect(result.resolves).toBe(31);
    });

    it('spends one extra resolution per duplicate version', async () => {
      const artistCharts = charts([50, 50, 50]);
      artistCharts.Alpha.splice(1, 0, 'Alpha Song 1 - Live');

      const result = await generate({ artistCharts });

      expect(result.perArtist).toEqual([10, 10, 10]);
      expect(versionKeys(result.tracks).size).toBe(30);
      expect(result.resolves).toBe(31);
    });

    it('spends one extra resolution per filtered-out track', async () => {
      const result = await generate(
        { artistCharts: charts([50, 50, 50]) },
        { acceptTrack: (track) => track.name !== 'Charlie Song 2' },
      );

      expect(result.perArtist).toEqual([10, 10, 10]);
      expect(result.tracks.map((track) => track.name)).not.toContain(
        'Charlie Song 2',
      );
      expect(result.resolves).toBe(31);
    });

    it('does not search for spare tracks an artist does not have', async () => {
      const result = await generate({ artistCharts: charts([10, 10, 10]) });

      expect(result.perArtist).toEqual([10, 10, 10]);
      expect(result.resolves).toBe(30);
      expect(result.searches).toBe(0);
    });
  });

  describe('top-up', () => {
    it('spreads a shortfall evenly over the artists with more candidates', async () => {
      const result = await generate({ artistCharts: charts([5, 50, 50]) });

      expect(result.perArtist).toEqual([5, 13, 12]);
      expect(result.resolves).toBe(30);
    });

    it('spreads the shortfall the same way when the dry artist is last', async () => {
      const result = await generate({ artistCharts: charts([50, 50, 5]) });

      expect(result.perArtist).toEqual([13, 12, 5]);
      expect(result.resolves).toBe(30);
    });

    it('skips an artist that runs out while topping up', async () => {
      const result = await generate({ artistCharts: charts([5, 50, 10]) });

      expect(result.perArtist).toEqual([5, 15, 10]);
      expect(result.resolves).toBe(30);
    });

    it('goes past the even margin when a single artist has to cover the rest', async () => {
      const result = await generate({ artistCharts: charts([0, 50, 10]) });

      expect(result.perArtist).toEqual([0, 20, 10]);
      expect(result.resolves).toBe(30);
    });

    it.each(ARTISTS)(
      'does not let spare tracks from a search for %s skew the distribution',
      async (searched) => {
        const result = await generate(
          {
            artistCharts: {
              ...charts([50, 50, 50]),
              [searched]: titles(searched, 8),
              Delta: titles('Delta', 5),
            },
            searchTracks: { [searched]: titles(searched, 10, 100) },
          },
          { artists: [...ARTISTS, 'Delta'] },
        );

        expect(result.perArtist).toEqual([12, 12, 11, 5]);
      },
    );

    it('returns every valid track when there are not enough candidates', async () => {
      const result = await generate({ artistCharts: charts([3, 4, 5]) });

      expect(result.perArtist).toEqual([3, 4, 5]);
      expect(result.resolves).toBe(12);
      expect(result.searches).toBe(3);
    });
  });

  describe('limits that do not shrink with the first pass', () => {
    it('keeps the full attempt allowance for an artist with poor matching', async () => {
      const chart = titles('Alpha', 50);

      const result = await generate(
        {
          artistCharts: { Alpha: chart },
          unresolvable: new Set(chart.slice(0, 29)),
        },
        { artists: ['Alpha'] },
      );

      expect(result.tracks).toHaveLength(10);
      expect(result.resolves).toBe(39);
      expect(result.searches).toBe(0);
    });

    it('keeps spare tracks from the one-shot search fallback', async () => {
      const result = await generate({
        artistCharts: charts([0, 8, 8]),
        searchTracks: {
          Bravo: titles('Bravo', 5, 100),
          Charlie: titles('Charlie', 5, 100),
        },
      });

      expect(result.perArtist).toEqual([0, 13, 13]);
      expect(result.searches).toBe(3);
    });
  });
});
