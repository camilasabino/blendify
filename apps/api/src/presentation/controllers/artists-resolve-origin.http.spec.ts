import type { INestApplication } from '@nestjs/common';
import { Test } from '@nestjs/testing';
import type { Server } from 'http';
import request from 'supertest';
import { SearchArtistsUseCase } from '@/application/use-cases/search-artists.use-case';
import { CATALOG_PROVIDER_FACTORY } from '@/domain/repositories/catalog-provider.port';
import { DISCOVERY_CATALOG } from '@/domain/repositories/discovery-catalog.port';
import { OptionalJwtAuthGuard } from '@/infrastructure/auth/optional-jwt-auth.guard';
import {
  createFakeSpotifyCatalog,
  spotifyArtist,
  type FakeSpotifyArtist,
} from '@/infrastructure/spotify/spotify-catalog.fake.testing';
import { GlobalExceptionFilter } from '@/presentation/filters/global-exception.filter';
import { listenOnLoopback } from '@/presentation/http/loopback.testing';
import { inMemoryRequestLimitProviders } from '@/presentation/request-limits/request-limits.testing';
import { ArtistsController } from './artists.controller';

type Case = {
  label: string;
  query: string;
  results: string[];
  suggested: number | null;
  typed: number | null;
};

function onlyResult(query: string, spotifyName: string): Case {
  return {
    label: `"${query}" against "${spotifyName}"`,
    query,
    results: [spotifyName],
    suggested: 0,
    typed: 0,
  };
}

function notTheAct(query: string, spotifyName: string): Case {
  return {
    label: `"${query}" against "${spotifyName}"`,
    query,
    results: [spotifyName],
    suggested: null,
    typed: null,
  };
}

const CASES: Case[] = [
  onlyResult('Duffy', 'Duffy'),
  onlyResult('Beyonce', 'Beyoncé'),
  onlyResult('Beyoncé', 'Beyoncé'),
  onlyResult('Кино', 'Кино'),
  onlyResult('BoA', 'BoA 보아'),
  onlyResult('아이유 (IU)', 'IU'),
  onlyResult('Cat Stevens', 'Yusuf / Cat Stevens'),
  onlyResult('Yusuf / Cat Stevens', 'Cat Stevens'),
  onlyResult('Drake feat. Rihanna', 'Drake'),
  notTheAct('Duffy', 'Duffy Power'),
  notTheAct('Air', 'Airbourne'),
  notTheAct('Muse', 'Museum'),
  notTheAct('Radiohead', 'Radiohead Tribute Band'),
  notTheAct('Кино', 'Кино и Алиса'),
  notTheAct('Drake feat. Rihanna', 'Rihanna'),
  {
    label: 'an exact name behind prefix acts',
    query: 'Duffy',
    results: ['Duffy Power', 'Duffy Tribute', 'Duffy'],
    suggested: 2,
    typed: 2,
  },
  {
    label: 'an exact name behind a slash alias',
    query: 'Cat Stevens',
    results: ['Yusuf / Cat Stevens', 'Cat Stevens'],
    suggested: 1,
    typed: 1,
  },
  {
    label: 'two homonyms',
    query: 'Alex Turner',
    results: ['Alex Turner', 'Alex Turner'],
    suggested: null,
    typed: 0,
  },
  {
    label: 'two homonyms among other acts',
    query: 'Alex Turner',
    results: ['Alex Turner Trio', 'Alex Turner', 'Alexa', 'Alex Turner'],
    suggested: null,
    typed: 1,
  },
  {
    label: 'two homonyms differing only in accents',
    query: 'Beyonce',
    results: ['Beyoncé', 'Beyonce'],
    suggested: null,
    typed: 0,
  },
  {
    label: 'an exact name and a bilingual equivalent',
    query: 'BoA',
    results: ['BoA 보아', 'BoA'],
    suggested: null,
    typed: 1,
  },
  {
    label: 'two acts matching only by alias',
    query: 'Cat Stevens',
    results: ['Yusuf / Cat Stevens', 'Steven / Cat Stevens'],
    suggested: null,
    typed: 0,
  },
  {
    label: 'two homonyms of the primary of a feat. reference',
    query: 'Drake feat. Rihanna',
    results: ['Drake', 'Drake'],
    suggested: null,
    typed: 0,
  },
];

describe('POST /api/artists/resolve by reference origin', () => {
  let app: INestApplication;
  let fake: ReturnType<typeof createFakeSpotifyCatalog>;

  beforeEach(async () => {
    fake = createFakeSpotifyCatalog();
    const module = await Test.createTestingModule({
      controllers: [ArtistsController],
      providers: [
        SearchArtistsUseCase,
        {
          provide: CATALOG_PROVIDER_FACTORY,
          useValue: { forMarket: () => fake.catalog },
        },
        { provide: DISCOVERY_CATALOG, useValue: {} },
        ...inMemoryRequestLimitProviders(),
      ],
    })
      .overrideGuard(OptionalJwtAuthGuard)
      .useValue({ canActivate: () => true })
      .compile();

    app = module.createNestApplication();
    app.useGlobalFilters(new GlobalExceptionFilter());
    await listenOnLoopback(app);
  });

  afterEach(async () => {
    await app.close();
    expect(fake.violations).toEqual([]);
  });

  function spotifyAnswers(
    query: string,
    names: readonly string[],
  ): FakeSpotifyArtist[] {
    const artists = names.map((name) => fake.addArtist(spotifyArtist(name)));
    page(query, artists);
    return artists;
  }

  function page(query: string, artists: readonly FakeSpotifyArtist[]) {
    fake.on(
      `search:artist:${query}`,
      { body: { artists: { items: artists.map(fake.artistJson) } } },
      1,
    );
  }

  async function resolvedIds(body: {
    names: string[];
    origin?: string;
  }): Promise<string[]> {
    fake.clearCache();
    const response = await request(app.getHttpServer() as Server)
      .post('/api/artists/resolve')
      .send(body)
      .expect(201);
    const result = response.body as {
      artists: { id: string }[];
      unresolved: string[];
    };
    expect(result.unresolved).toEqual(
      result.artists.length > 0 ? [] : body.names,
    );
    return result.artists.map((artist) => artist.id);
  }

  describe.each(CASES)('$label', ({ query, results, suggested, typed }) => {
    const idAt = (artists: FakeSpotifyArtist[], index: number | null) =>
      index === null ? [] : [artists[index].id];

    it(`More like ${suggested === null ? 'drops it' : 'resolves it'}`, async () => {
      const artists = spotifyAnswers(query, results);

      expect(
        await resolvedIds({ names: [query], origin: 'suggestion' }),
      ).toEqual(idAt(artists, suggested));
    });

    it(`a user-written name ${typed === null ? 'is unresolved' : 'resolves as before'}`, async () => {
      const artists = spotifyAnswers(query, results);

      expect(await resolvedIds({ names: [query] })).toEqual(
        idAt(artists, typed),
      );
    });
  });

  describe.each([
    ['exact homonyms', 'Alex Turner', ['Alex Turner', 'Alex Turner']],
    ['three homonyms', 'Nirvana', ['Nirvana', 'Nirvana', 'Nirvana']],
    [
      'alias-only matches',
      'Cat Stevens',
      ['Yusuf / Cat Stevens', 'Steven / Cat Stevens'],
    ],
  ])('%s', (_label, query, names) => {
    it('are dropped from More like whatever the result order', async () => {
      const artists = spotifyAnswers(query, names);
      const rotations = artists.map((_, index) => [
        ...artists.slice(index),
        ...artists.slice(0, index),
      ]);

      expect(
        await resolvedIds({ names: [query], origin: 'suggestion' }),
      ).toEqual([]);
      for (const order of [...rotations, [...artists].reverse()]) {
        page(query, order);
        expect(
          await resolvedIds({ names: [query], origin: 'suggestion' }),
        ).toEqual([]);
      }
    });
  });

  describe.each([
    ['by exact name', 'Alex Turner', 'Alex Turner'],
    ['by Unicode equivalence', 'Beyonce', 'Beyoncé'],
    ['by bilingual name', 'BoA', 'BoA 보아'],
    ['by slash alias', 'Cat Stevens', 'Yusuf / Cat Stevens'],
    ['by feat. primary', 'Drake feat. Rihanna', 'Drake'],
  ])('one artist matching %s', (_label, query, spotifyName) => {
    it('is not ambiguous when Spotify repeats its id', async () => {
      const act = fake.addArtist(spotifyArtist(spotifyName));
      page(query, [act, act, act]);

      expect(
        await resolvedIds({ names: [query], origin: 'suggestion' }),
      ).toEqual([act.id]);
    });

    it('is still ambiguous when a second id matches among the repeats', async () => {
      const act = fake.addArtist(spotifyArtist(spotifyName));
      const other = fake.addArtist(spotifyArtist(spotifyName));
      page(query, [act, act, other, act]);

      expect(
        await resolvedIds({ names: [query], origin: 'suggestion' }),
      ).toEqual([]);
    });
  });

  it('ignores body fields it does not know, so a newer web can add one', async () => {
    const [act] = spotifyAnswers('Alex Turner', ['Alex Turner']);
    const body = { names: ['Alex Turner'], fieldFromANewerWeb: true };

    expect(await resolvedIds(body)).toEqual([act.id]);
  });

  it('rejects an unknown origin before searching', async () => {
    await request(app.getHttpServer() as Server)
      .post('/api/artists/resolve')
      .send({ names: ['Alex Turner'], origin: 'paste' })
      .expect(400);

    expect(fake.requests).toEqual([]);
  });
});
