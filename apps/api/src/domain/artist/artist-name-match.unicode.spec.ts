import { Artist } from '@/domain/artist/artist.entity';
import { ArtistId } from '@/domain/value-objects/artist-id.vo';
import {
  normalizeArtistName,
  pickNamedArtist,
  pickUnambiguousArtist,
} from './artist-name-match';

function artists(...names: string[]): Artist[] {
  return names.map((name, index) =>
    Artist.create({ id: ArtistId.create(`id-${index}`), name }),
  );
}

describe('normalizeArtistName across scripts', () => {
  it.each([
    ['Cyrillic', 'Кино', 'Алиса'],
    ['Japanese kanji', '坂本龍一', '久石譲'],
    ['Japanese kana', 'きゃりーぱみゅぱみゅ', 'ずっと真夜中でいいのに。'],
    ['Korean', '새소년', '혁오'],
    ['Arabic', 'فيروز', 'أم كلثوم'],
    ['symbols', '!!!', '???'],
    ['symbols of different length', '!', '!!!'],
    ['Cyrillic short i', 'Мой', 'Мои'],
    ['Japanese dakuten', 'かき', 'がき'],
    ['shared Latin prefix', 'DJ Кино', 'DJ Алиса'],
    ['shared digits', 'Группа 2', 'Алиса 2'],
  ])('keeps %s names distinct: %s / %s', (_label, left, right) => {
    expect(normalizeArtistName(left)).not.toBe('');
    expect(normalizeArtistName(right)).not.toBe('');
    expect(normalizeArtistName(left)).not.toBe(normalizeArtistName(right));
  });

  it.each([
    ['Cyrillic case', 'КИНО', 'кино'],
    ['Cyrillic decomposed input', 'Мой', 'Мой'.normalize('NFD')],
    ['Hangul decomposed input', '새소년', '새소년'.normalize('NFD')],
    ['halfwidth katakana', 'ｱｲﾄﾞﾙ', 'アイドル'],
    ['fullwidth Latin', 'ＹＯＡＳＯＢＩ', 'YOASOBI'],
    ['fullwidth symbols', '！！！', '!!!'],
    ['punctuation around Cyrillic', '«Кино»', 'Кино'],
    ['Greek accents', 'Μίκης', 'Μικης'],
  ])('unifies %s', (_label, left, right) => {
    expect(normalizeArtistName(left)).toBe(normalizeArtistName(right));
  });

  it.each([
    ['Radiohead', 'radiohead'],
    ['Sigur Rós', 'sigur ros'],
    ['Björk', 'bjork'],
    ['Beyoncé', 'beyonce'],
    ['Björk'.normalize('NFD'), 'bjork'],
    ['AC/DC', 'ac dc'],
    ['P!nk', 'p nk'],
    ['Simon & Garfunkel', 'simon and garfunkel'],
    ["Guns N' Roses", 'guns n roses'],
    ['Guns Nʼ Roses', 'guns n roses'],
    ['Israel Kamakawiwoʻole', 'israel kamakawiwo ole'],
    ['Rock´n´roll', 'rock n roll'],
    ['65daysofstatic', '65daysofstatic'],
    ['  The   National  ', 'the national'],
  ])('keeps the existing Latin key for %s', (name, key) => {
    expect(normalizeArtistName(name)).toBe(key);
  });

  it.each(['MØ', 'Ø'])(
    'keeps Latin letters without a decomposition: %s',
    (name) => {
      expect(normalizeArtistName(name)).toBe(name.toLowerCase());
    },
  );

  it.each(['', '   ', '́'])('has no key for %j', (name) => {
    expect(normalizeArtistName(name)).toBe('');
  });
});

describe('pickUnambiguousArtist across scripts', () => {
  it.each(['Кино', '坂本龍一', 'きゃりーぱみゅぱみゅ', '새소년', '!!!'])(
    'picks the exact match for %s',
    (name) => {
      const candidates = artists('Radiohead', name, 'Björk');

      expect(pickUnambiguousArtist(name, candidates)?.name).toBe(name);
    },
  );

  it.each(['Кино', '坂本龍一', '새소년', '!!!', 'Sui Generis'])(
    'rejects two homonyms named %s',
    (name) => {
      expect(pickUnambiguousArtist(name, artists(name, name))).toBeUndefined();
    },
  );

  it.each([
    ['Radiohead', 'Кино'],
    ['Radiohead', '!!!'],
    ['Кино', 'Алиса'],
    ['Кино', 'Radiohead'],
    ['!!!', 'Кино'],
    ['!', '!!!'],
    ['嵐', '嵐山'],
    ['가', '강산'],
    ['Björk', 'Björk & Thom Yorke'],
    ['Кино', 'Кино и Алиса'],
    ['Кино', 'Киномеханики'],
  ])('does not match %s to %s', (query, candidate) => {
    expect(pickUnambiguousArtist(query, artists(candidate))).toBeUndefined();
  });

  it('matches a bilingual name to its Latin form when it is the only candidate', () => {
    expect(pickUnambiguousArtist('BoA 보아', artists('BoA'))?.name).toBe('BoA');
  });
});

describe('pickNamedArtist across scripts', () => {
  it('does not treat a candidate in another script as a match', () => {
    expect(
      pickNamedArtist('Radiohead', artists('Кино', '!!!')),
    ).toBeUndefined();
  });

  it.each(['Кино', '坂本龍一', '새소년', '!!!'])(
    'prefers the exact match for %s over the first hit',
    (name) => {
      expect(pickNamedArtist(name, artists('Алиса', name))?.name).toBe(name);
    },
  );

  it.each([
    ['Radiohead', 'Radiohead Trio'],
    ['Björk', 'Björk & Thom Yorke'],
    ['Кино', 'Кино и Алиса'],
  ])('does not take %s to be %s', (query, candidate) => {
    expect(pickNamedArtist(query, artists('Кино', candidate))?.name).not.toBe(
      candidate,
    );
  });
});
