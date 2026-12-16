import { Artist } from './artist.entity';
import { ArtistId } from '@/domain/value-objects/artist-id.vo';
import {
  normalizeArtistName,
  pickNamedArtist,
  pickUnambiguousArtist,
} from './artist-name-match';

function artist(id: string, name: string): Artist {
  return Artist.create({ id: ArtistId.create(id), name });
}

describe('normalizeArtistName', () => {
  it('normalizes accents, punctuation, and &', () => {
    expect(normalizeArtistName('  Café & Tacvba!! ')).toBe('cafe and tacvba');
  });
});

describe('pickNamedArtist', () => {
  const pick = (query: string, names: string[]) =>
    pickNamedArtist(
      query,
      names.map((name, index) => artist(`${index}`, name)),
    )?.id.getValue();

  it.each([
    ['radiohead', ['Radiohead Tribute', 'Radiohead', 'Radio Head'], '1'],
    ['Al Green', ['Soul Asylum', 'Al Green'], '1'],
    ['cafe  tacvba!', ['Café Tacvba', 'Other'], '0'],
  ])('picks the exact name for %s among %j', (query, names, id) => {
    expect(pick(query, names)).toBe(id);
  });

  it('keeps the provider ranking between homonyms', () => {
    expect(pick('Nirvana', ['Nirvana', 'Nirvana'])).toBe('0');
  });

  it.each([
    ['Duffy', ['Duffy Power']],
    ['Air', ['Airbourne']],
    ['radiohead', ['Radiohead Tribute Band']],
    ['Muse', ['Museum']],
    ['Sia', ['Sianna']],
    ['Radiohead Tribute Band', ['Radiohead']],
  ])('does not take a prefix as evidence: %s / %j', (query, names) => {
    expect(pick(query, names)).toBeUndefined();
  });

  it.each([
    ['zzz', ['Alpha', 'Beta']],
    ['Кино', ['Алиса', 'Radiohead']],
    ['Radiohead', ['Кино', '!!!']],
    ['!!!', ['Alpha', '???']],
    ['Al Green', ['Soul Asylum', 'Soulja Boy']],
    ['Cat Stevens', ['Yusuf / Someone Else']],
    ['Cat Stevens / Yusuf', ['Someone / Cat Stevens']],
    ['Drake feat. Rihanna', ['Calvin Harris feat. Rihanna']],
    ['Drake feat. Rihanna', ['Rihanna']],
    ['Rihanna', ['Drake feat. Rihanna']],
  ])('does not pick an arbitrary artist for %s among %j', (query, names) => {
    expect(pick(query, names)).toBeUndefined();
  });

  it.each([
    ['Cat Stevens', 'Yusuf / Cat Stevens'],
    ['Yusuf / Cat Stevens', 'Cat Stevens'],
    ['Drake feat. Rihanna', 'Drake'],
    ['아이유 (IU)', 'IU'],
  ])('keeps the legitimate match of %s with %s', (query, name) => {
    expect(pick(query, ['Unrelated', name])).toBe('1');
  });

  it('prefers a direct match over an earlier alias match', () => {
    expect(pick('Cat Stevens', ['Yusuf / Cat Stevens', 'Cat Stevens'])).toBe(
      '1',
    );
  });

  it('prefers the exact key over an earlier bilingual equivalent', () => {
    expect(pick('BoA', ['BoA 보아', 'BoA'])).toBe('1');
  });

  it.each([
    ['anything', []],
    ['   ', ['Alpha', 'Beta']],
    ['!!!', ['Al Green']],
  ])('returns undefined for %j among %j', (query, names) => {
    expect(pick(query, names)).toBeUndefined();
  });
});

describe('pickUnambiguousArtist', () => {
  const pick = (query: string, candidates: Artist[]) =>
    pickUnambiguousArtist(query, candidates)?.id.getValue();

  it('returns the unique exact match among unrelated candidates', () => {
    expect(
      pick('Sui Generis', [
        artist('1', 'Other Artist'),
        artist('2', 'Sui Generis'),
        artist('3', 'Another Artist'),
      ]),
    ).toBe('2');
  });

  it('matches normalized case, accents and punctuation', () => {
    expect(
      pick('cafe  tacvba!', [artist('1', 'Café Tacvba'), artist('2', 'Other')]),
    ).toBe('1');
  });

  it('returns undefined for homonyms in any order', () => {
    const a = artist('a', 'Sui Generis');
    const b = artist('b', 'Sui Generis');
    expect(pick('Sui Generis', [a, b])).toBeUndefined();
    expect(pick('Sui Generis', [b, a])).toBeUndefined();
  });

  it('does not treat the same artist repeated in the results as ambiguous', () => {
    expect(
      pick('Sui Generis', [
        artist('1', 'Sui Generis'),
        artist('1', 'Sui Generis'),
      ]),
    ).toBe('1');
  });

  it('is not made ambiguous by acts that only start alike', () => {
    expect(
      pick('radiohead', [
        artist('1', 'Radiohead Tribute'),
        artist('2', 'Radiohead'),
        artist('3', 'Radiohead Tribute Band'),
      ]),
    ).toBe('2');
  });

  it.each([
    ['Duffy', 'Duffy Power'],
    ['Air', 'Airbourne'],
    ['radiohead', 'Radiohead Tribute Band'],
    ['Cat Stevens', 'Yusuf / Cat Stevens'],
    ['Drake feat. Rihanna', 'Drake'],
    ['Al Green', 'Soul Asylum'],
    ['!!!', 'Al Green'],
  ])('does not credit %s to %s even as the only candidate', (query, name) => {
    expect(pick(query, [artist('1', name)])).toBeUndefined();
  });

  it('returns undefined without candidates', () => {
    expect(pick('anything', [])).toBeUndefined();
  });
});
