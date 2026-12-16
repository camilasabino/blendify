import { Artist } from '@/domain/artist/artist.entity';
import { ArtistId } from '@/domain/value-objects/artist-id.vo';
import {
  normalizeArtistName,
  pickBestArtistMatch,
  pickStrictArtistMatch,
  pickUniqueArtistMatch,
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

describe('pickUniqueArtistMatch across scripts', () => {
  it.each(['Кино', '坂本龍一', 'きゃりーぱみゅぱみゅ', '새소년', '!!!'])(
    'picks the exact match for %s',
    (name) => {
      const candidates = artists('Radiohead', name, 'Björk');

      expect(pickUniqueArtistMatch(name, candidates)?.name).toBe(name);
    },
  );

  it.each(['Кино', '坂本龍一', '새소년', '!!!', 'Sui Generis'])(
    'rejects two homonyms named %s',
    (name) => {
      expect(pickUniqueArtistMatch(name, artists(name, name))).toBeUndefined();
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
  ])('does not match %s to %s', (query, candidate) => {
    expect(pickUniqueArtistMatch(query, artists(candidate))).toBeUndefined();
  });

  it('keeps the unique prefix rule for Latin names', () => {
    expect(
      pickUniqueArtistMatch('Björk', artists('Björk & Thom Yorke'))?.name,
    ).toBe('Björk & Thom Yorke');
    expect(
      pickUniqueArtistMatch('Björk', artists('Björk Trio', 'Björk Orchestra')),
    ).toBeUndefined();
  });

  it('applies the prefix rule to other scripts only at a word boundary', () => {
    expect(pickUniqueArtistMatch('Кино', artists('Кино и Алиса'))?.name).toBe(
      'Кино и Алиса',
    );
    expect(
      pickUniqueArtistMatch('Кино', artists('Киномеханики')),
    ).toBeUndefined();
    expect(
      pickUniqueArtistMatch('Кино', artists('Кино и Алиса', 'Кино и ДДТ')),
    ).toBeUndefined();
  });

  it('matches a bilingual name to its Latin form when it is the only candidate', () => {
    expect(pickUniqueArtistMatch('BoA 보아', artists('BoA'))?.name).toBe('BoA');
  });
});

describe('pickStrictArtistMatch across scripts', () => {
  it('does not treat a candidate in another script as a prefix of anything', () => {
    expect(
      pickStrictArtistMatch('Radiohead', artists('Кино', '!!!')),
    ).toBeUndefined();
  });

  it.each(['Кино', '坂本龍一', '새소년', '!!!'])('resolves %s', (name) => {
    expect(pickStrictArtistMatch(name, artists('Radiohead', name))?.name).toBe(
      name,
    );
  });
});

describe('pickBestArtistMatch across scripts', () => {
  it.each(['Кино', '坂本龍一', '새소년', '!!!'])(
    'prefers the exact match for %s over the first hit',
    (name) => {
      expect(pickBestArtistMatch(name, artists('Алиса', name))?.name).toBe(
        name,
      );
    },
  );

  it('prefers a real prefix over an earlier candidate in another script', () => {
    expect(
      pickBestArtistMatch('Radiohead', artists('Кино', 'Radiohead Trio'))?.name,
    ).toBe('Radiohead Trio');
  });
});
