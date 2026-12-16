import { PopularityMode } from '@melofuse/contracts';
import { createWorld, makeTrack } from './generation-world.testing';

const SELECTED = makeTrack('Sade', 'Smooth Operator');
const UNRELATED = makeTrack('Other Artist', 'Other Song');
const SIMILAR = ['Anita Baker', 'Maxwell', 'Seal', 'Basia', 'Everything'].map(
  (artistName) => ({ artistName, name: `${artistName} Tune` }),
);

function setup(input: {
  hits: (typeof SELECTED)[];
  resolved: typeof SELECTED | null;
}) {
  const world = createWorld({ similarTracks: SIMILAR });
  world.catalog.searchTracks.mockResolvedValue(input.hits);
  world.resolveTrack.mockImplementation((artistName, title) =>
    Promise.resolve(
      artistName === SELECTED.artistName
        ? input.resolved
        : makeTrack(artistName, title),
    ),
  );

  const execute = (uri?: string) =>
    world.discover.execute({
      kind: 'discover_track',
      trackId: SELECTED.id.getValue(),
      track: {
        id: SELECTED.id.getValue(),
        name: SELECTED.name,
        artistId: SELECTED.artistId.getValue(),
        artistName: SELECTED.artistName,
        uri,
      },
      targetTrackCount: 5,
      popularity: PopularityMode.BALANCED,
    });

  return { ...world, execute };
}

describe('Discover by Track seed resolution', () => {
  it.each([
    ['the search returns only unrelated tracks', [UNRELATED], undefined],
    ['the search returns nothing', [], undefined],
    ['the snapshot URI belongs to another track', [UNRELATED], UNRELATED.uri],
    ['the snapshot URI is malformed', [], 'spotify:track:'],
  ])(
    'fails without recommending anything when %s',
    async (_label, hits, uri) => {
      const { execute, discovery } = setup({ hits, resolved: null });

      await expect(execute(uri)).rejects.toMatchObject({
        code: 'TRACK_RESOLVE_FAILED',
      });
      expect(discovery.getSimilarTracks).not.toHaveBeenCalled();
    },
  );

  it('uses the selected track when it is in the results but not first', async () => {
    const { execute, resolveTrack } = setup({
      hits: [UNRELATED, SELECTED],
      resolved: null,
    });

    const playlist = await execute();

    expect(playlist.seeds[0]).toMatchObject({ id: SELECTED.id.getValue() });
    expect(resolveTrack).not.toHaveBeenCalledWith(
      SELECTED.artistName,
      SELECTED.name,
      { artistId: SELECTED.artistId.getValue() },
    );
  });

  it('does not replace the selected id with another version matching by artist and title', async () => {
    const reissue = makeTrack('Sade', 'Smooth Operator - Remastered');
    const { execute, discovery } = setup({
      hits: [UNRELATED],
      resolved: reissue,
    });

    await expect(execute()).rejects.toMatchObject({
      code: 'TRACK_RESOLVE_FAILED',
    });
    expect(discovery.getSimilarTracks).not.toHaveBeenCalled();
  });

  it.each([
    ['unrelated tracks', [UNRELATED]],
    ['nothing', []],
  ])(
    'keeps the manual selection when the search returns %s',
    async (_label, hits) => {
      const { execute } = setup({ hits, resolved: null });

      const playlist = await execute(SELECTED.uri);

      expect(playlist.seeds[0]).toMatchObject({
        id: SELECTED.id.getValue(),
        name: SELECTED.name,
        artistName: SELECTED.artistName,
      });
    },
  );
});
