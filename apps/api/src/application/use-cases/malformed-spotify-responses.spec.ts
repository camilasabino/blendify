import { PopularityMode } from '@melofuse/contracts';
import { Logger } from '@nestjs/common';
import { createWorld, type World } from './generation-harness.testing';

const songs = (prefix: string) => [
  `${prefix} Lantern`,
  `${prefix} Harbour`,
  `${prefix} Meridian`,
];

function creditless(world: World, artistName: string, title: string) {
  const json = world.spotify.trackJson(world.track(artistName, title));
  return { id: json.id, uri: json.uri, name: json.name };
}

function pageWithCreditlessItem(
  world: World,
  artistName: string,
  titles: readonly string[],
) {
  return {
    tracks: {
      items: [
        creditless(world, artistName, titles[0]),
        ...titles.map((title) =>
          world.spotify.trackJson(world.track(artistName, title)),
        ),
      ],
    },
  };
}

const artistMix = (world: World, names: readonly string[]) =>
  world.artistMix.execute({
    kind: 'artist_mix',
    artistIds: names.map(world.artistId),
    artists: names.map(world.snapshot),
    tracksPerSeed: 3,
    popularity: PopularityMode.POPULAR,
  });

const genreMix = (world: World) =>
  world.genreMix.execute({
    kind: 'genre_mix',
    genreIds: ['rock'],
    tracksPerSeed: 4,
    popularity: PopularityMode.POPULAR,
  });

const trackNames = (playlist: { tracks: readonly { name: string }[] }) =>
  playlist.tracks.map((track) => track.name).sort();

beforeAll(() => {
  Logger.overrideLogger(false);
});

describe('generation over a Spotify page with an unreadable item', () => {
  it('Artist Mix builds the playlist from the valid items of its search fallback', async () => {
    const world = createWorld({
      artistCharts: { Zephyrine: [] },
      searchTracks: { Zephyrine: songs('Amber') },
    });
    world.spotify.on('search:track:artist:"Zephyrine"', {
      body: pageWithCreditlessItem(world, 'Zephyrine', songs('Amber')),
    });

    const playlist = await artistMix(world, ['Zephyrine']);

    expect(trackNames(playlist)).toEqual(songs('Amber').sort());
  });

  it('Genre Mix builds the playlist from the valid items of its seed-artist search', async () => {
    const world = createWorld({
      tagArtists: { rock: [{ name: 'Zephyrine' }] },
      searchTracks: { Zephyrine: songs('Amber') },
    });
    world.spotify.on('search:track:artist:"Zephyrine"', {
      body: pageWithCreditlessItem(world, 'Zephyrine', songs('Amber')),
    });

    const playlist = await genreMix(world);

    expect(playlist.tracks.length).toBeGreaterThan(0);
    expect(songs('Amber')).toEqual(
      expect.arrayContaining(trackNames(playlist)),
    );
  });

  it('Discover Track keeps a candidate whose resolve page has an unreadable item', async () => {
    const acts = ['Zephyrine', 'Quillon', 'Vantablue', 'Ossuary'];
    const world = createWorld({
      similarTracks: acts.map((artistName) => ({
        artistName,
        name: `${artistName} Lantern`,
      })),
    });
    world.spotify.on(
      'search:track:track:"Zephyrine Lantern" artist:"Zephyrine"',
      {
        body: pageWithCreditlessItem(world, 'Zephyrine', ['Zephyrine Lantern']),
      },
    );
    const seed = world.trackSnapshot('Xylograph', 'Root Song');

    const playlist = await world.discover.execute({
      kind: 'discover_track',
      trackId: seed.id,
      track: seed,
      targetTrackCount: 4,
      popularity: PopularityMode.POPULAR,
    });

    expect(trackNames(playlist)).toEqual(
      acts.map((name) => `${name} Lantern`).sort(),
    );
  });

  it('Discover Artist keeps a similar artist whose search page has a null item', async () => {
    const world = createWorld({
      artists: ['Xylograph'],
      similarArtists: ['Zephyrine', 'Quillon'],
      artistCharts: { Zephyrine: songs('Amber'), Quillon: songs('Cobalt') },
    });
    world.spotify.on('search:artist:Zephyrine', {
      body: {
        artists: {
          items: [null, world.spotify.artistJson(world.artist('Zephyrine'))],
        },
      },
    });

    const playlist = await world.discover.execute({
      kind: 'discover_artist',
      artistId: world.artistId('Xylograph'),
      artist: world.snapshot('Xylograph'),
      targetTrackCount: 6,
      popularity: PopularityMode.POPULAR,
    });

    expect(trackNames(playlist)).toEqual(
      [...songs('Amber'), ...songs('Cobalt')].sort(),
    );
  });
});

describe('generation over an unusable Spotify response', () => {
  it('Artist Mix fails as an unavailable catalog instead of finding no tracks', async () => {
    const world = createWorld({ artistCharts: { Zephyrine: [] } });
    world.spotify.on('search:track:artist:"Zephyrine"', { body: {} });

    await expect(artistMix(world, ['Zephyrine'])).rejects.toMatchObject({
      code: 'CATALOG_UNAVAILABLE',
    });
  });

  it('Genre Mix fails as an unavailable catalog instead of finding no tracks', async () => {
    const world = createWorld({
      tagArtists: { rock: [{ name: 'Zephyrine' }] },
    });
    world.spotify.on('search:track:artist:"Zephyrine"', { body: {} });

    await expect(genreMix(world)).rejects.toMatchObject({
      code: 'CATALOG_UNAVAILABLE',
    });
  });

  it('Discover Artist fails as an unavailable catalog when the artist search has no list', async () => {
    const world = createWorld({
      artists: ['Xylograph'],
      similarArtists: ['Zephyrine', 'Quillon'],
    });
    world.spotify.on((request) => request.params.type === 'artist', {
      body: { artists: {} },
    });

    await expect(
      world.discover.execute({
        kind: 'discover_artist',
        artistId: world.artistId('Xylograph'),
        artist: world.snapshot('Xylograph'),
        targetTrackCount: 6,
        popularity: PopularityMode.POPULAR,
      }),
    ).rejects.toMatchObject({ code: 'CATALOG_UNAVAILABLE' });
  });

  it('Artist Mix fails as an unavailable catalog when a resolve page has only unreadable items', async () => {
    const world = createWorld({
      artistCharts: { Zephyrine: ['Amber Lantern'] },
    });
    world.spotify.on('search:track:track:"Amber Lantern" artist:"Zephyrine"', {
      body: { tracks: { items: [{ name: 'Amber Lantern' }, { id: 'x' }] } },
    });

    await expect(artistMix(world, ['Zephyrine'])).rejects.toMatchObject({
      code: 'CATALOG_UNAVAILABLE',
    });
  });

  it('a resolve page that genuinely has no match is still no tracks found', async () => {
    const world = createWorld({
      artistCharts: { Zephyrine: ['Amber Lantern'] },
    });
    world.spotify.on('search:track:track:"Amber Lantern" artist:"Zephyrine"', {
      body: { tracks: { items: [] } },
    });

    await expect(artistMix(world, ['Zephyrine'])).rejects.toMatchObject({
      code: 'NO_TRACKS_FOUND',
    });
  });

  it('a search that genuinely finds nothing is still an empty result', async () => {
    const world = createWorld({ artistCharts: { Zephyrine: [] } });

    await expect(artistMix(world, ['Zephyrine'])).rejects.toMatchObject({
      code: 'NO_TRACKS_FOUND',
    });
  });
});
