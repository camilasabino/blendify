import { PopularityMode } from '@melofuse/contracts';
import { createWorld, titles } from './generation-harness.testing';

type DisplayVariant = {
  explicit?: boolean;
  guestCreditedFirst?: boolean;
};

const ARTISTS = ['Sade', 'Portishead'];

function seededRandom(seed: number): () => number {
  let state = seed;
  return () => {
    state = (state * 1_664_525 + 1_013_904_223) % 4_294_967_296;
    return state / 4_294_967_296;
  };
}

async function generateWith(variant: DisplayVariant) {
  jest.spyOn(Math, 'random').mockImplementation(seededRandom(42));
  const world = createWorld({
    artistCharts: {
      Sade: titles('Sade', 12),
      Portishead: titles('Portishead', 12),
    },
  });
  const guest = world.artist('Guest');
  for (const recording of world.spotify.tracks()) {
    recording.explicit = variant.explicit;
    if (variant.guestCreditedFirst) {
      recording.artistIds = [guest.id, ...recording.artistIds];
    }
  }

  const playlist = await world.artistMix.execute({
    kind: 'artist_mix',
    artistIds: ARTISTS.map(world.artistId),
    artists: ARTISTS.map(world.snapshot),
    tracksPerSeed: 6,
    popularity: PopularityMode.BALANCED,
  });

  const selectedIds = new Set(ARTISTS.map(world.artistId));
  expect(
    playlist.tracks.filter(
      (track) => !selectedIds.has(track.artistId.getValue()),
    ),
  ).toEqual([]);

  return playlist.tracks.map((track) => ({
    title: track.name,
    artistName: track.artistName,
  }));
}

describe('display metadata does not steer generation', () => {
  afterEach(() => {
    jest.restoreAllMocks();
  });

  it('selects the same tracks whatever the explicit classification', async () => {
    const unreported = await generateWith({});

    expect(unreported).toHaveLength(12);
    await expect(generateWith({ explicit: true })).resolves.toEqual(unreported);
    await expect(generateWith({ explicit: false })).resolves.toEqual(
      unreported,
    );
  });

  it('selects the same tracks whatever the credited artist order', async () => {
    const baseline = await generateWith({});

    const reordered = await generateWith({ guestCreditedFirst: true });

    expect(reordered).toEqual(baseline);
  });
});
