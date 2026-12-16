import { Artist } from '@/domain/artist/artist.entity';
import { BusinessRuleError } from '@/domain/errors/business-rule.error';
import type { CatalogProviderPort } from '@/domain/repositories/catalog-provider.port';
import { ArtistId } from '@/domain/value-objects/artist-id.vo';
import { CatalogArtistIdentity } from './catalog-artist-identity';

function artist(id: string, name: string): Artist {
  return Artist.create({ id: ArtistId.create(id), name });
}

function provider(search: (name: string) => Promise<Artist[]>) {
  const searchArtists = jest.fn(search);
  const catalog = { searchArtists } as unknown as CatalogProviderPort;
  return { catalog, searchArtists };
}

describe('CatalogArtistIdentity', () => {
  it('resolves the one catalog artist a name identifies', async () => {
    const { catalog, searchArtists } = provider(() =>
      Promise.resolve([
        artist('other', 'Alex Turner Band'),
        artist('am', 'Alex Turner'),
      ]),
    );

    const resolved = await new CatalogArtistIdentity(
      catalog,
      10,
    ).resolveCreditedArtist('Alex Turner');

    expect(resolved?.id.getValue()).toBe('am');
    expect(searchArtists).toHaveBeenCalledWith('Alex Turner', 10);
  });

  it.each([
    ['in Spotify order', ['am', 'ht']],
    ['in reverse order', ['ht', 'am']],
  ])('has no identity for exact homonyms %s', async (_label, ids) => {
    const { catalog } = provider(() =>
      Promise.resolve(ids.map((id) => artist(id, 'Alex Turner'))),
    );

    await expect(
      new CatalogArtistIdentity(catalog, 10).resolveCreditedArtist(
        'Alex Turner',
      ),
    ).resolves.toBeNull();
  });

  it('ignores placeholder catalog artists', async () => {
    const { catalog } = provider(() =>
      Promise.resolve([artist('va', 'Various Artists')]),
    );

    await expect(
      new CatalogArtistIdentity(catalog, 10).resolveCreditedArtist(
        'Various Artists',
      ),
    ).resolves.toBeNull();
  });

  it('looks each normalized name up once per generation', async () => {
    const { catalog, searchArtists } = provider(() =>
      Promise.resolve([artist('b', 'Beyoncé')]),
    );
    const identity = new CatalogArtistIdentity(catalog, 10);

    await identity.resolveCreditedArtist('Beyoncé');
    await identity.resolveCreditedArtist('beyonce');

    expect(searchArtists).toHaveBeenCalledTimes(1);
  });

  it('retries a lookup that failed instead of remembering the failure', async () => {
    const quota = new BusinessRuleError(
      'Spotify rate limit.',
      'SPOTIFY_RATE_LIMITED',
    );
    const { catalog, searchArtists } = provider(() =>
      Promise.resolve([artist('am', 'Alex Turner')]),
    );
    searchArtists.mockRejectedValueOnce(quota);
    const identity = new CatalogArtistIdentity(catalog, 10);

    await expect(identity.resolveCreditedArtist('Alex Turner')).rejects.toBe(
      quota,
    );
    await expect(
      identity.resolveCreditedArtist('Alex Turner'),
    ).resolves.toMatchObject({
      name: 'Alex Turner',
    });
  });

  it('does not search for a name without letters or symbols', async () => {
    const { catalog, searchArtists } = provider(() => Promise.resolve([]));

    await expect(
      new CatalogArtistIdentity(catalog, 10).resolveCreditedArtist('   '),
    ).resolves.toBeNull();
    expect(searchArtists).not.toHaveBeenCalled();
  });
  it('does not credit a name to an artist that only starts alike', async () => {
    const { catalog } = provider(() =>
      Promise.resolve([artist('power', 'Duffy Power')]),
    );
    const identity = new CatalogArtistIdentity(catalog, 10);

    await expect(identity.resolveCreditedArtist('Duffy')).resolves.toBeNull();
    await expect(identity.resolveSeedArtist('Duffy')).resolves.toMatchObject({
      name: 'Duffy Power',
    });
  });

  it('treats an exact and a bilingual artist sharing the name as ambiguous', async () => {
    const { catalog } = provider(() =>
      Promise.resolve([artist('one', 'BoA'), artist('two', 'BoA 보아')]),
    );

    await expect(
      new CatalogArtistIdentity(catalog, 10).resolveCreditedArtist('BoA'),
    ).resolves.toBeNull();
  });

  it('stops searching at the limit but keeps answering known names', async () => {
    const { catalog, searchArtists } = provider((name) =>
      Promise.resolve([artist(name, name)]),
    );
    const identity = new CatalogArtistIdentity(catalog, 1);

    await identity.resolveCreditedArtist('Blur');
    await expect(identity.resolveCreditedArtist('Pulp')).resolves.toBeNull();
    await expect(identity.resolveCreditedArtist('Blur')).resolves.toMatchObject(
      { name: 'Blur' },
    );
    expect(searchArtists).toHaveBeenCalledTimes(1);

    identity.allowSearchesUpTo(2);
    await expect(identity.resolveCreditedArtist('Pulp')).resolves.toMatchObject(
      { name: 'Pulp' },
    );
    expect(searchArtists).toHaveBeenCalledTimes(2);
  });

  it('counts failed searches against the limit', async () => {
    const { catalog, searchArtists } = provider(() =>
      Promise.reject(new Error('Spotify unavailable')),
    );
    const identity = new CatalogArtistIdentity(catalog, 1);

    await expect(identity.resolveCreditedArtist('Blur')).rejects.toThrow();
    await expect(identity.resolveCreditedArtist('Blur')).resolves.toBeNull();
    expect(searchArtists).toHaveBeenCalledTimes(1);
  });
});
