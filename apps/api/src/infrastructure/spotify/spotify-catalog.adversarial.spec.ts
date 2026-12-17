import { Logger } from '@nestjs/common';
import { CatalogUnavailableError } from '@/domain/errors/catalog-unavailable.error';
import {
  createFakeSpotifyCatalog,
  spotifyArtist,
  spotifyTrack,
  type FakeSpotifyArtist,
  type FakeSpotifyCatalogInput,
  type FakeSpotifyTrack,
} from './spotify-catalog.fake.testing';

type Order = 'as listed' | 'reversed';

const ORDERS: readonly Order[] = ['as listed', 'reversed'];

function catalogAnswering(
  artistName: string,
  title: string,
  answered: readonly FakeSpotifyTrack[],
  artists: readonly FakeSpotifyArtist[],
  order: Order = 'as listed',
) {
  const spotify = createFakeSpotifyCatalog({ artists, tracks: answered });
  spotify.listSearch(
    `track:"${title}" artist:"${artistName}"`,
    order === 'reversed' ? [...answered].reverse() : answered,
  );
  return spotify;
}

async function resolvedId(
  spotify: ReturnType<typeof createFakeSpotifyCatalog>,
  artistName: string,
  title: string,
  artistId?: string,
): Promise<string | null> {
  const track = await spotify.catalog.resolveTrack(artistName, title, {
    artistId,
  });
  return track ? track.id.getValue() : null;
}

beforeAll(() => {
  Logger.overrideLogger(false);
});

describe('artists that share a name', () => {
  const british = spotifyArtist('Nirvana');
  const american = spotifyArtist('Nirvana');
  const britishLithium = spotifyTrack('Lithium', [british]);
  const americanLithium = spotifyTrack('Lithium', [american]);
  const americanOnly = spotifyTrack('Breed', [american]);
  const artists = [british, american];
  const both = [britishLithium, americanLithium];

  it('are two ids, not one', () => {
    expect(british.id).not.toBe(american.id);
  });

  describe.each(ORDERS)('with Spotify answering %s', (order) => {
    const spotify = () =>
      catalogAnswering('Nirvana', 'Lithium', both, artists, order);

    it('leaves a title both recorded unresolved without an artist id', async () => {
      await expect(
        resolvedId(spotify(), 'Nirvana', 'Lithium'),
      ).resolves.toBeNull();
    });

    it.each([
      ['British', british, britishLithium],
      ['American', american, americanLithium],
    ])(
      'resolves it to the %s act when its id is given',
      async (_, act, own) => {
        await expect(
          resolvedId(spotify(), 'Nirvana', 'Lithium', act.id),
        ).resolves.toBe(own.id);
      },
    );
  });

  it('resolves a title only one of them recorded', async () => {
    const answered = catalogAnswering(
      'Nirvana',
      'Breed',
      [britishLithium, americanOnly],
      artists,
    );

    await expect(resolvedId(answered, 'Nirvana', 'Breed')).resolves.toBe(
      americanOnly.id,
    );
  });

  it('does not borrow the other act recording for a scoped miss', async () => {
    const answered = catalogAnswering(
      'Nirvana',
      'Breed',
      [americanOnly],
      artists,
    );

    await expect(
      resolvedId(answered, 'Nirvana', 'Breed', british.id),
    ).resolves.toBeNull();
  });

  it('does not let one act cached resolution answer for the other', async () => {
    const spotify = catalogAnswering('Nirvana', 'Lithium', both, artists);

    await resolvedId(spotify, 'Nirvana', 'Lithium', british.id);

    await expect(
      resolvedId(spotify, 'Nirvana', 'Lithium', american.id),
    ).resolves.toBe(americanLithium.id);
    await expect(resolvedId(spotify, 'Nirvana', 'Lithium')).resolves.toBeNull();
  });

  it('does not let a scoped miss hide the unscoped recording', async () => {
    const spotify = catalogAnswering(
      'Nirvana',
      'Breed',
      [americanOnly],
      artists,
    );

    await resolvedId(spotify, 'Nirvana', 'Breed', british.id);

    await expect(resolvedId(spotify, 'Nirvana', 'Breed')).resolves.toBe(
      americanOnly.id,
    );
  });
});

describe('names and titles in other scripts', () => {
  it.each([
    ['Cyrillic', 'Кино', 'Группа крови', 'Алиса'],
    ['Japanese', '椎名林檎', '丸ノ内サディスティック', '東京事変'],
    ['Korean', '혁오', '위잉위잉', '잔나비'],
    ['Greek', 'Τρύπες', 'Ακούω την αγάπη', 'Ξύλινα Σπαθιά'],
    ['Arabic', 'فيروز', 'نسم علينا الهوى', 'أم كلثوم'],
    ['Hebrew', 'כוורת', 'יו יה', 'תמוז'],
  ])(
    '%s: the same title by another artist is never the answer',
    async (_script, artistName, title, otherName) => {
      const artist = spotifyArtist(artistName);
      const other = spotifyArtist(otherName);
      const own = spotifyTrack(title, [artist]);
      const cover = spotifyTrack(title, [other]);
      const spotify = catalogAnswering(
        artistName,
        title,
        [cover, own],
        [artist, other],
      );

      await expect(resolvedId(spotify, artistName, title)).resolves.toBe(
        own.id,
      );
      await expect(
        resolvedId(spotify, artistName, title, artist.id),
      ).resolves.toBe(own.id);
    },
  );

  it.each([
    ['Cyrillic', 'Кино', 'Звезда по имени Солнце'],
    ['Japanese', '椎名林檎', '本能'],
    ['symbols only', '!!!', 'Heart of Hearts'],
  ])(
    '%s: a result set holding only another artist resolves to nothing',
    async (_script, artistName, title) => {
      const other = spotifyArtist('Quillon');
      const spotify = catalogAnswering(
        artistName,
        title,
        [spotifyTrack(title, [other])],
        [other],
      );

      await expect(resolvedId(spotify, artistName, title)).resolves.toBeNull();
    },
  );

  it('keeps two acts apart when both names are only symbols', async () => {
    const chk = spotifyArtist('!!!');
    const other = spotifyArtist('???');
    const own = spotifyTrack('One Girl', [chk]);
    const spotify = catalogAnswering(
      '!!!',
      'One Girl',
      [spotifyTrack('One Girl', [other]), own],
      [chk, other],
    );

    await expect(resolvedId(spotify, '!!!', 'One Girl')).resolves.toBe(own.id);
  });
});

describe('collaborations and multiple credits', () => {
  const host = spotifyArtist('Zephyrine');
  const guest = spotifyArtist('Quillon');
  const third = spotifyArtist('Vantablue');
  const duet = spotifyTrack('Meridian', [host, guest, third]);
  const spotify = () =>
    catalogAnswering('Quillon', 'Meridian', [duet], [host, guest, third]);

  it.each([
    ['first', host],
    ['middle', guest],
    ['last', third],
  ])(
    'attributes the track to the %s credit when scoped to it',
    async (_, act) => {
      const track = await spotify().catalog.resolveTrack(
        'Quillon',
        'Meridian',
        {
          artistId: act.id,
        },
      );

      expect(track?.artistId.getValue()).toBe(act.id);
      expect(track?.artistName).toBe(act.name);
    },
  );

  it('keeps every credit, in Spotify order, whichever one was asked for', async () => {
    const track = await spotify().catalog.resolveTrack('Quillon', 'Meridian', {
      artistId: guest.id,
    });

    expect(track?.artists).toEqual(
      [host, guest, third].map(({ id, name }) => ({ id, name })),
    );
  });

  it('does not claim the track for a guest name that carries no id', async () => {
    await expect(
      resolvedId(spotify(), 'Quillon', 'Meridian'),
    ).resolves.toBeNull();
  });

  it('refuses a scope that appears in none of the credits', async () => {
    await expect(
      resolvedId(spotify(), 'Quillon', 'Meridian', spotifyArtist('Quillon').id),
    ).resolves.toBeNull();
  });
});

describe('title variants', () => {
  const band = spotifyArtist('Zephyrine');
  const answer = async (
    wanted: string,
    found: readonly string[],
    order: Order = 'as listed',
  ) => {
    const spotify = catalogAnswering(
      band.name,
      wanted,
      found.map((title) => spotifyTrack(title, [band])),
      [band],
      order,
    );
    const track = await spotify.catalog.resolveTrack(band.name, wanted);
    return track?.name ?? null;
  };

  it.each([
    ['Lantern', 'Lantern - 2011 Remaster'],
    ['Lantern', 'Lantern (feat. Quillon)'],
    ['Lantern', 'Lantern - Live at Leeds'],
    ['Lantern', 'Lantern [Deluxe Edition]'],
    ['Lantern - Radio Edit', 'Lantern'],
    ['Cancion', 'Canción - En Vivo'],
  ])('%s is answered by %s', async (wanted, found) => {
    await expect(answer(wanted, [found])).resolves.toBe(found);
  });

  it.each([
    ['Lantern', 'Lanterns'],
    ['Lantern', 'Lantern Waltz'],
    ['Lantern', 'Lantern - Part Two'],
    ['Lantern', 'The Lantern Keeper'],
    ['Lantern Waltz', 'Lantern'],
  ])('%s is not answered by %s', async (wanted, found) => {
    await expect(answer(wanted, [found])).resolves.toBeNull();
  });

  it.each(ORDERS)(
    'the exact title beats a variant with Spotify answering %s',
    async (order) => {
      await expect(
        answer('Lantern', ['Lantern - 2011 Remaster', 'Lantern'], order),
      ).resolves.toBe('Lantern');
    },
  );
});

describe('incomplete and empty responses', () => {
  const band = spotifyArtist('Zephyrine');
  const own = spotifyTrack('Lantern', [band]);
  const label = 'search:track:track:"Lantern" artist:"Zephyrine"';
  const catalog = (input: FakeSpotifyCatalogInput = {}) =>
    createFakeSpotifyCatalog({ artists: [band], tracks: [own], ...input });

  it.each([
    ['a null item', () => null],
    ['an item without id', () => ({ name: 'Lantern', uri: 'spotify:track:x' })],
    ['an item without uri', () => ({ id: 'no-uri', name: 'Lantern' })],
  ])('skips %s and resolves the valid one behind it', async (_, broken) => {
    const spotify = catalog();
    spotify.on(label, {
      body: { tracks: { items: [broken(), spotify.trackJson(own)] } },
    });

    await expect(resolvedId(spotify, 'Zephyrine', 'Lantern')).resolves.toBe(
      own.id,
    );
  });

  it.each([
    ['no tracks key', {}],
    ['no items key', { tracks: {} }],
    ['items that are not a list', { tracks: { items: 'unavailable' } }],
  ])('%s is an unavailable catalog, not a missing track', async (_, body) => {
    const spotify = catalog();
    spotify.on(label, { body }, 1);

    await expect(
      resolvedId(spotify, 'Zephyrine', 'Lantern'),
    ).rejects.toBeInstanceOf(CatalogUnavailableError);
    await expect(resolvedId(spotify, 'Zephyrine', 'Lantern')).resolves.toBe(
      own.id,
    );
  });

  it('an empty result is remembered as a missing track', async () => {
    const spotify = catalog();
    spotify.on(label, { body: { tracks: { items: [] } } }, 1);

    await expect(
      resolvedId(spotify, 'Zephyrine', 'Lantern'),
    ).resolves.toBeNull();
    await expect(
      resolvedId(spotify, 'Zephyrine', 'Lantern'),
    ).resolves.toBeNull();
    expect(spotify.requests).toEqual([label]);
  });

  it('a track without credits is not attributed to the requested name', async () => {
    const orphan = spotifyTrack('Lantern', []);
    const spotify = catalog();
    spotify.on(label, {
      body: { tracks: { items: [spotify.trackJson(orphan)] } },
    });

    await expect(
      spotify.catalog.resolveTrack('Zephyrine', 'Lantern', {
        artistId: band.id,
      }),
    ).rejects.toBeInstanceOf(CatalogUnavailableError);
  });

  it('a search with no hits is an empty list', async () => {
    await expect(
      catalog().catalog.searchTracks('artist:"Vantablue"'),
    ).resolves.toEqual([]);
    await expect(catalog().catalog.searchArtists('Vantablue')).resolves.toEqual(
      [],
    );
  });
});

describe('request parameters', () => {
  const band = spotifyArtist('Zephyrine');
  const discography = Array.from({ length: 14 }, (_, index) =>
    spotifyTrack(`Lantern ${String(index + 1).padStart(2, '0')}`, [band]),
  );
  const query = 'artist:"Zephyrine"';
  const catalog = (market?: string, tracks = discography) =>
    createFakeSpotifyCatalog({ artists: [band], tracks, market });
  const ids = (tracks: readonly { id: { getValue(): string } }[]) =>
    tracks.map((track) => track.id.getValue());

  it.each([
    [50, 10],
    [10, 10],
    [3, 3],
    [0, 1],
    [-5, 1],
  ])('a limit of %i is sent as %i', async (asked, sent) => {
    const spotify = catalog();

    await spotify.catalog.searchTracks(query, { limit: asked });

    expect(spotify.calls.map((call) => call.params.limit)).toEqual([sent]);
    expect(spotify.violations).toEqual([]);
  });

  it('pages do not overlap and do not share a cache entry', async () => {
    const spotify = catalog();

    const first = await spotify.catalog.searchTracks(query, { offset: 0 });
    const second = await spotify.catalog.searchTracks(query, { offset: 10 });

    expect(ids(first)).toEqual(discography.slice(0, 10).map((t) => t.id));
    expect(ids(second)).toEqual(discography.slice(10).map((t) => t.id));
  });

  it('a negative offset is sent as the first page', async () => {
    const spotify = catalog();

    await spotify.catalog.searchTracks(query, { offset: -10 });

    expect(spotify.calls.map((call) => call.params.offset)).toEqual([0]);
  });

  it.each(['GB', 'AR'])(
    'searches, resolutions and track lookups all carry the %s market',
    async (market) => {
      const spotify = catalog(market);

      await spotify.catalog.searchArtists('Zephyrine');
      await spotify.catalog.searchTracks(query);
      await spotify.catalog.resolveTrack('Zephyrine', 'Lantern 01');
      await spotify.catalog.getTracksByIds([discography[0].id]);

      expect(spotify.calls.map((call) => call.params.market)).toEqual(
        Array(4).fill(market),
      );
      expect(spotify.violations).toEqual([]);
    },
  );

  it('a recording unavailable in the market does not resolve', async () => {
    const argentineOnly = spotifyTrack('Lantern', [band], { markets: ['AR'] });

    await expect(
      resolvedId(catalog('GB', [argentineOnly]), 'Zephyrine', 'Lantern'),
    ).resolves.toBeNull();
    await expect(
      resolvedId(catalog('AR', [argentineOnly]), 'Zephyrine', 'Lantern'),
    ).resolves.toBe(argentineOnly.id);
  });

  it('ids are looked up as given and returned in the order asked', async () => {
    const spotify = catalog();
    const asked = [discography[5].id, discography[2].id, discography[9].id];

    const tracks = await spotify.catalog.getTracksByIds(asked);

    expect(ids(tracks)).toEqual(asked);
    expect(spotify.requests).toEqual(asked.map((id) => `tracks:${id}`));
  });
});

describe('partial failures', () => {
  const band = spotifyArtist('Zephyrine');
  const own = spotifyTrack('Lantern', [band]);
  const label = 'search:track:track:"Lantern" artist:"Zephyrine"';
  const catalog = () =>
    createFakeSpotifyCatalog({ artists: [band], tracks: [own] });
  const failure = (status: number) => ({
    status,
    body: { error: { status, message: 'simulated' } },
  });

  it('a single 5xx is retried once and recovered from', async () => {
    const spotify = catalog();
    spotify.on(label, failure(502), 1);

    await expect(resolvedId(spotify, 'Zephyrine', 'Lantern')).resolves.toBe(
      own.id,
    );
    expect(spotify.requests).toEqual([label, label]);
  });

  it.each([500, 403])(
    'a persistent %i is an unavailable catalog, not a missing track',
    async (status) => {
      const spotify = catalog();
      spotify.on(label, failure(status));

      await expect(
        resolvedId(spotify, 'Zephyrine', 'Lantern'),
      ).rejects.toBeInstanceOf(CatalogUnavailableError);
      expect(spotify.cacheKeys()).toEqual([]);
    },
  );

  it('a rejected query resolves to nothing without being remembered', async () => {
    const spotify = catalog();
    spotify.on(label, failure(400), 1);

    await expect(
      resolvedId(spotify, 'Zephyrine', 'Lantern'),
    ).resolves.toBeNull();
    await expect(resolvedId(spotify, 'Zephyrine', 'Lantern')).resolves.toBe(
      own.id,
    );
  });

  it('a 401 is retried once with a newly issued token', async () => {
    const spotify = catalog();
    spotify.on(label, failure(401), 1);

    await expect(resolvedId(spotify, 'Zephyrine', 'Lantern')).resolves.toBe(
      own.id,
    );
    await expect(
      Promise.all(
        spotify.getAccessToken.mock.results.map(
          (result) => result.value as Promise<string>,
        ),
      ),
    ).resolves.toEqual(['simulated-app-token-0', 'simulated-app-token-1']);
    expect(spotify.violations).toEqual([]);
  });

  it('a second 401 gives up instead of looping', async () => {
    const spotify = catalog();
    spotify.on(label, failure(401));

    await expect(
      resolvedId(spotify, 'Zephyrine', 'Lantern'),
    ).rejects.toBeInstanceOf(CatalogUnavailableError);
    expect(spotify.requests).toEqual([label, label]);
  });

  it.each([
    ['QUOTA_EXCEEDED', 'SPOTIFY_QUOTA_EXCEEDED'],
    [undefined, 'SPOTIFY_RATE_LIMITED'],
  ])(
    'a 429 with reason %s surfaces as %s and is not retried',
    async (reason, code) => {
      const spotify = catalog();
      spotify.on(label, {
        status: 429,
        headers: { 'retry-after': '1' },
        body: { error: { status: 429, message: 'Too many requests', reason } },
      });

      await expect(
        resolvedId(spotify, 'Zephyrine', 'Lantern'),
      ).rejects.toMatchObject({ code });
      expect(spotify.requests).toEqual([label]);
      expect(spotify.cacheKeys()).toEqual([]);
    },
  );
});
