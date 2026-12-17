import { Logger } from '@nestjs/common';
import { CatalogUnavailableError } from '@/domain/errors/catalog-unavailable.error';
import { InvalidProviderResponseError } from '@/domain/errors/invalid-provider-response.error';
import {
  createFakeSpotifyCatalog,
  spotifyArtist,
  spotifyTrack,
  type FakeSpotifyCatalog,
  type FakeSpotifyTrack,
} from './spotify-catalog.fake.testing';

const band = spotifyArtist('Zephyrine');
const own = spotifyTrack('Lantern', [band]);
const other = spotifyTrack('Harbour', [band]);

const RESOLVE = 'search:track:track:"Lantern" artist:"Zephyrine"';
const TRACK_SEARCH = 'search:track:artist:"Zephyrine"';
const ARTIST_SEARCH = 'search:artist:Zephyrine';

type Json = Record<string, unknown>;

const catalog = () =>
  createFakeSpotifyCatalog({ artists: [band], tracks: [own, other] });

const without = (key: string) => (json: Json) => {
  const copy = { ...json };
  delete copy[key];
  return copy;
};
const withValue = (key: string, value: unknown) => (json: Json) => ({
  ...json,
  [key]: value,
});

const UNREADABLE_TRACKS: Array<[string, (json: Json) => unknown]> = [
  ['without artists', without('artists')],
  ['with null artists', withValue('artists', null)],
  ['with artists that are not a list', withValue('artists', 'Zephyrine')],
  ['with no credits', withValue('artists', [])],
  ['with a null credit', withValue('artists', [null])],
  [
    'with a primary credit without id',
    withValue('artists', [{ name: 'Zephyrine' }]),
  ],
  [
    'with a primary credit without name',
    withValue('artists', [{ id: band.id }]),
  ],
  ['without id', without('id')],
  ['without uri', without('uri')],
  ['without name', without('name')],
  ['with a blank name', withValue('name', '   ')],
];

const UNREADABLE_ARTISTS: Array<[string, unknown]> = [
  ['null', null],
  ['without id', { name: 'Zephyrine' }],
  ['without name', { id: 'nameless' }],
  ['with a blank name', { id: 'blank', name: '  ' }],
  ['that is not an object', 'Zephyrine'],
];

const UNREADABLE_PAGES: Array<[string, (key: string) => unknown]> = [
  ['no body', () => undefined],
  ['no list key', () => ({})],
  ['no items key', (key) => ({ [key]: {} })],
  ['null items', (key) => ({ [key]: { items: null } })],
  ['items that are not a list', (key) => ({ [key]: { items: 'unavailable' } })],
];

function answerTracks(
  spotify: FakeSpotifyCatalog,
  label: string,
  items: unknown[],
  times = Number.POSITIVE_INFINITY,
): void {
  spotify.on(label, { body: { tracks: { items } } }, times);
}

const json = (spotify: FakeSpotifyCatalog, track: FakeSpotifyTrack): Json =>
  spotify.trackJson(track);

async function resolvedId(
  spotify: FakeSpotifyCatalog,
  artistId?: string,
): Promise<string | null> {
  const track = await spotify.catalog.resolveTrack('Zephyrine', 'Lantern', {
    artistId,
  });
  return track ? track.id.getValue() : null;
}

beforeAll(() => {
  Logger.overrideLogger(false);
});

describe.each(UNREADABLE_TRACKS)('a track item %s', (_name, breakItem) => {
  const broken = (spotify: FakeSpotifyCatalog) => breakItem(json(spotify, own));

  it('is skipped by resolveTrack in favour of the valid match behind it', async () => {
    const spotify = catalog();
    answerTracks(spotify, RESOLVE, [broken(spotify), json(spotify, own)]);

    await expect(resolvedId(spotify)).resolves.toBe(own.id);
  });

  it('is skipped by a resolveTrack scoped to the artist', async () => {
    const spotify = catalog();
    answerTracks(spotify, RESOLVE, [broken(spotify), json(spotify, own)]);

    await expect(resolvedId(spotify, band.id)).resolves.toBe(own.id);
  });

  it('is left out of searchTracks, which keeps the valid items in order', async () => {
    const spotify = catalog();
    answerTracks(spotify, TRACK_SEARCH, [
      json(spotify, own),
      broken(spotify),
      json(spotify, other),
    ]);

    const tracks = await spotify.catalog.searchTracks('artist:"Zephyrine"');

    expect(tracks.map((track) => track.id.getValue())).toEqual([
      own.id,
      other.id,
    ]);
  });

  it('alone in a resolve page is an unavailable catalog, not a remembered miss', async () => {
    const spotify = catalog();
    answerTracks(spotify, RESOLVE, [broken(spotify)], 1);

    await expect(resolvedId(spotify)).rejects.toBeInstanceOf(
      CatalogUnavailableError,
    );
    expect(spotify.cacheKeys()).toEqual([]);
    await expect(resolvedId(spotify)).resolves.toBe(own.id);
  });

  it('alone in a search page is an unavailable catalog, not an empty result', async () => {
    const spotify = catalog();
    answerTracks(spotify, TRACK_SEARCH, [broken(spotify)], 1);

    await expect(
      spotify.catalog.searchTracks('artist:"Zephyrine"'),
    ).rejects.toBeInstanceOf(CatalogUnavailableError);
    expect(spotify.cacheKeys()).toEqual([]);
    await expect(
      spotify.catalog.searchTracks('artist:"Zephyrine"'),
    ).resolves.toHaveLength(2);
  });
});

describe.each(UNREADABLE_ARTISTS)('an artist item %s', (_name, broken) => {
  const answer = (
    spotify: FakeSpotifyCatalog,
    items: unknown[],
    times = Number.POSITIVE_INFINITY,
  ) => spotify.on(ARTIST_SEARCH, { body: { artists: { items } } }, times);

  it('is left out of searchArtists, which keeps the valid one', async () => {
    const spotify = catalog();
    answer(spotify, [broken, spotify.artistJson(band)]);

    const artists = await spotify.catalog.searchArtists('Zephyrine');

    expect(artists.map((artist) => artist.id.getValue())).toEqual([band.id]);
  });
});

describe('a page where nothing is readable', () => {
  it('is an unavailable catalog for searchArtists and is not cached', async () => {
    const spotify = catalog();
    spotify.on(
      ARTIST_SEARCH,
      { body: { artists: { items: [{ name: 'Zephyrine' }, { id: 'x' }] } } },
      1,
    );

    await expect(
      spotify.catalog.searchArtists('Zephyrine'),
    ).rejects.toBeInstanceOf(CatalogUnavailableError);
    expect(spotify.cacheKeys()).toEqual([]);
    await expect(spotify.catalog.searchArtists('Zephyrine')).resolves.toEqual([
      expect.objectContaining({ name: 'Zephyrine' }),
    ]);
  });

  it.each([
    ['empty', []],
    ['only null placeholders', [null, null]],
  ])('is different from a page that is %s', async (_name, items) => {
    const spotify = catalog();
    answerTracks(spotify, TRACK_SEARCH, items);
    spotify.on(ARTIST_SEARCH, { body: { artists: { items } } });

    await expect(
      spotify.catalog.searchTracks('artist:"Zephyrine"'),
    ).resolves.toEqual([]);
    await expect(spotify.catalog.searchArtists('Zephyrine')).resolves.toEqual(
      [],
    );
  });
});

describe.each(UNREADABLE_PAGES)('a response with %s', (_name, body) => {
  it('fails searchTracks as an unavailable catalog and is not cached', async () => {
    const spotify = catalog();
    spotify.on(TRACK_SEARCH, { body: body('tracks') }, 1);

    await expect(
      spotify.catalog.searchTracks('artist:"Zephyrine"'),
    ).rejects.toBeInstanceOf(CatalogUnavailableError);
    expect(spotify.cacheKeys()).toEqual([]);
    await expect(
      spotify.catalog.searchTracks('artist:"Zephyrine"'),
    ).resolves.toHaveLength(2);
  });

  it('fails resolveTrack as an unavailable catalog and is not cached', async () => {
    const spotify = catalog();
    spotify.on(RESOLVE, { body: body('tracks') }, 1);

    const error = await resolvedId(spotify).catch((reason: unknown) => reason);
    expect(error).toBeInstanceOf(CatalogUnavailableError);
    expect((error as CatalogUnavailableError).cause).toBeInstanceOf(
      InvalidProviderResponseError,
    );
    expect(spotify.cacheKeys()).toEqual([]);
    await expect(resolvedId(spotify)).resolves.toBe(own.id);
  });

  it('fails searchArtists as an unavailable catalog and is not cached', async () => {
    const spotify = catalog();
    spotify.on(ARTIST_SEARCH, { body: body('artists') }, 1);

    await expect(
      spotify.catalog.searchArtists('Zephyrine'),
    ).rejects.toBeInstanceOf(CatalogUnavailableError);
    expect(spotify.cacheKeys()).toEqual([]);
    await expect(
      spotify.catalog.searchArtists('Zephyrine'),
    ).resolves.toHaveLength(1);
  });
});

describe('what a partially readable resolve page may conclude', () => {
  it('a match is remembered', async () => {
    const spotify = catalog();
    answerTracks(spotify, RESOLVE, [
      without('artists')(json(spotify, own)),
      json(spotify, own),
    ]);

    await expect(resolvedId(spotify)).resolves.toBe(own.id);
    await expect(resolvedId(spotify)).resolves.toBe(own.id);
    expect(spotify.requests).toEqual([RESOLVE]);
  });

  it.each([
    ['unscoped', undefined],
    ['scoped', band.id],
  ])('a %s miss is not remembered', async (_name, artistId) => {
    const spotify = catalog();
    answerTracks(
      spotify,
      RESOLVE,
      [without('uri')(json(spotify, own)), json(spotify, other)],
      1,
    );

    await expect(resolvedId(spotify, artistId)).resolves.toBeNull();
    expect(spotify.cacheKeys()).toEqual([]);
    await expect(resolvedId(spotify, artistId)).resolves.toBe(own.id);
  });
});

describe('a homonym recording that arrives unreadable', () => {
  const british = spotifyArtist('Nirvana');
  const american = spotifyArtist('Nirvana');
  const britishLithium = spotifyTrack('Lithium', [british]);
  const americanLithium = spotifyTrack('Lithium', [american]);
  const label = 'search:track:track:"Lithium" artist:"Nirvana"';

  const UNREADABLE_WITH_CREDITS: Array<[string, (json: Json) => unknown]> = [
    ['without uri', without('uri')],
    ['without id', without('id')],
    [
      'with a null credit ahead of its own',
      withValue('artists', [null, { id: american.id, name: 'Nirvana' }]),
    ],
  ];

  describe.each(UNREADABLE_WITH_CREDITS)('%s', (_name, breakItem) => {
    const answering = (reversed: boolean) => {
      const spotify = createFakeSpotifyCatalog({
        artists: [british, american],
        tracks: [britishLithium, americanLithium],
      });
      const items = [
        spotify.trackJson(britishLithium),
        breakItem(spotify.trackJson(americanLithium)),
      ];
      answerTracks(spotify, label, reversed ? items.reverse() : items);
      return spotify;
    };

    it.each([
      ['after', false],
      ['before', true],
    ])(
      'still makes the title ambiguous when listed %s the valid one',
      async (_position, reversed) => {
        await expect(
          answering(reversed).catalog.resolveTrack('Nirvana', 'Lithium'),
        ).resolves.toBeNull();
      },
    );

    it('does not stop a resolution scoped to the valid act', async () => {
      const track = await answering(false).catalog.resolveTrack(
        'Nirvana',
        'Lithium',
        { artistId: british.id },
      );

      expect(track?.id.getValue()).toBe(britishLithium.id);
    });
  });
});

describe('an unreadable lookup by id', () => {
  it.each(UNREADABLE_TRACKS)(
    'of a track %s is an invalid response',
    async (_name, breakItem) => {
      const spotify = catalog();
      spotify.on(
        `tracks:${own.id}`,
        { body: breakItem(json(spotify, own)) },
        1,
      );

      await expect(
        spotify.catalog.getTracksByIds([own.id]),
      ).rejects.toBeInstanceOf(InvalidProviderResponseError);
      expect(spotify.cacheKeys()).toEqual([]);
    },
  );

  it.each(UNREADABLE_ARTISTS)(
    'of an artist %s is an invalid response',
    async (_name, broken) => {
      const spotify = catalog();
      spotify.on(`artists:${band.id}`, { body: broken }, 1);

      await expect(
        spotify.catalog.getArtistsByIds([band.id]),
      ).rejects.toBeInstanceOf(InvalidProviderResponseError);
      expect(spotify.cacheKeys()).toEqual([]);
    },
  );
});
