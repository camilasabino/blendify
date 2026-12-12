import { PopularityMode } from '@blendify/contracts';
import { Track } from '@/domain/track/track.entity';
import { ArtistId } from '@/domain/value-objects/artist-id.vo';
import { TrackId } from '@/domain/value-objects/track-id.vo';
import {
  artistSnapshot,
  createWorld,
  slug,
  titles,
} from './generation-world.testing';

type DisplayVariant = {
  explicit?: boolean;
  credits?: (artistName: string) => Array<{ id: string; name: string }>;
};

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
  world.resolveTrack.mockImplementation((artistName: string, title: string) => {
    const id = `${slug(artistName)}--${slug(title)}`;
    return Promise.resolve(
      Track.create({
        id: TrackId.create(id),
        name: title,
        artistId: ArtistId.create(slug(artistName)),
        artistName,
        durationMs: 200_000,
        popularity: 50,
        uri: `spotify:track:${id}`,
        explicit: variant.explicit,
        artists: variant.credits?.(artistName),
      }),
    );
  });

  const playlist = await world.artistMix.execute({
    kind: 'artist_mix',
    artistIds: ['sade', 'portishead'],
    artists: [artistSnapshot('Sade'), artistSnapshot('Portishead')],
    tracksPerSeed: 6,
    popularity: PopularityMode.BALANCED,
  });

  return playlist.tracks.map((track) => ({
    id: track.id.getValue(),
    artistId: track.artistId.getValue(),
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

    const reordered = await generateWith({
      credits: (artistName) => [
        { id: 'guest-id', name: 'Guest' },
        { id: slug(artistName), name: artistName },
      ],
    });

    expect(reordered).toEqual(baseline);
  });
});
