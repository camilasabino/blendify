import { PopularityMode } from '@melofuse/contracts';
import { createWorld, type World } from './generation-harness.testing';

const ARTIST = 'Sade';
const TITLE = 'Smooth Operator';
const SEED_QUERY = `track:"${TITLE}" artist:"${ARTIST}"`;
const SIMILAR = ['Anita Baker', 'Maxwell', 'Seal', 'Basia', 'Everything'].map(
  (artistName) => ({ artistName, name: `${artistName} Tune` }),
);

type Hits = 'nothing' | 'unrelated' | 'selected-second';

function unrelatedTrack(world: World) {
  return world.trackSnapshot('Other Artist', 'Other Song');
}

function setup(hits: Hits, options: { reissue?: boolean } = {}) {
  const world = createWorld({ artists: [ARTIST], similarTracks: SIMILAR });
  const unrelated = world.track('Other Artist', 'Other Song');
  const selected =
    hits === 'selected-second'
      ? world.trackSnapshot(ARTIST, TITLE)
      : {
          id: 'selected-id-absent-from-the-catalog',
          name: TITLE,
          artistId: world.artistId(ARTIST),
          artistName: ARTIST,
          uri: 'spotify:track:selected-id-absent-from-the-catalog',
        };
  if (options.reissue) {
    world.track(ARTIST, `${TITLE} - Remastered`);
  }
  world.spotify.listSearch(
    SEED_QUERY,
    {
      nothing: [],
      unrelated: [unrelated],
      'selected-second': [unrelated, world.track(ARTIST, TITLE)],
    }[hits],
  );

  const execute = (uri?: string) =>
    world.discover.execute({
      kind: 'discover_track',
      trackId: selected.id,
      track: { ...selected, uri },
      targetTrackCount: 5,
      popularity: PopularityMode.BALANCED,
    });

  return { ...world, selected, execute };
}

describe('Discover by Track seed resolution', () => {
  it.each<[string, Hits, (world: World) => string | undefined]>([
    ['the search returns only unrelated tracks', 'unrelated', () => undefined],
    ['the search returns nothing', 'nothing', () => undefined],
    [
      'the snapshot URI belongs to another track',
      'unrelated',
      (world) => unrelatedTrack(world).uri,
    ],
    ['the snapshot URI is malformed', 'nothing', () => 'spotify:track:'],
  ])(
    'fails without recommending anything when %s',
    async (_label, hits, uriFor) => {
      const world = setup(hits);
      const { execute, discovery } = world;
      const uri = uriFor(world);

      await expect(execute(uri)).rejects.toMatchObject({
        code: 'TRACK_RESOLVE_FAILED',
      });
      expect(discovery.getSimilarTracks).not.toHaveBeenCalled();
    },
  );

  it('uses the selected track when it is in the results but not first', async () => {
    const { execute, resolveTrack, selected } = setup('selected-second');

    const playlist = await execute();

    expect(playlist.seeds[0]).toMatchObject({ id: selected.id });
    expect(resolveTrack).not.toHaveBeenCalledWith(ARTIST, TITLE, {
      artistId: selected.artistId,
    });
  });

  it('does not replace the selected id with another version matching by artist and title', async () => {
    const { execute, discovery } = setup('unrelated', { reissue: true });

    await expect(execute()).rejects.toMatchObject({
      code: 'TRACK_RESOLVE_FAILED',
    });
    expect(discovery.getSimilarTracks).not.toHaveBeenCalled();
  });

  it.each<[string, Hits]>([
    ['unrelated tracks', 'unrelated'],
    ['nothing', 'nothing'],
  ])(
    'keeps the manual selection when the search returns %s',
    async (_label, hits) => {
      const { execute, selected } = setup(hits);

      const playlist = await execute(selected.uri);

      expect(playlist.seeds[0]).toMatchObject({
        id: selected.id,
        name: TITLE,
        artistName: ARTIST,
      });
    },
  );
});
