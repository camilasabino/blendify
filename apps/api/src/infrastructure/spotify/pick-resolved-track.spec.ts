import { pickResolvedTrack } from './pick-resolved-track';
import { Track } from '@/domain/track/track.entity';
import { ArtistId } from '@/domain/value-objects/artist-id.vo';
import { TrackId } from '@/domain/value-objects/track-id.vo';

function track(
  id: string,
  name: string,
  artistId: string,
  artistName: string,
): Track {
  return Track.create({
    id: TrackId.create(id),
    name,
    artistId: ArtistId.create(artistId),
    artistName,
    durationMs: 200_000,
    popularity: 50,
    uri: `spotify:track:${id}`,
  });
}

describe('pickResolvedTrack homonym guard', () => {
  it('does not fall back to Stephen Duffy / Gráinne Duffy for Duffy', () => {
    const picked = pickResolvedTrack(
      [
        track('1', 'Mercy', 'stephen', 'Stephen Duffy'),
        track('2', 'Mercy', 'grainne', 'Gráinne Duffy'),
      ],
      'Duffy',
      'Mercy',
    );
    expect(picked).toBeNull();
  });

  it('keeps the exact Duffy match when present', () => {
    const duffy = track('3', 'Mercy', 'duffy-id', 'Duffy');
    const picked = pickResolvedTrack(
      [
        track('1', 'Mercy', 'stephen', 'Stephen Duffy'),
        duffy,
        track('2', 'Mercy', 'grainne', 'Gráinne Duffy'),
      ],
      'Duffy',
      'Mercy',
    );
    expect(picked?.id.getValue()).toBe('3');
  });

  it('allows id-scoped pools without requiring name equality', () => {
    const collab = track('4', 'Mercy', 'duffy-id', 'Duffy');
    const picked = pickResolvedTrack([collab], 'Duffy', 'Mercy', {
      requireArtistNameMatch: false,
    });
    expect(picked?.id.getValue()).toBe('4');
  });

  it('rejects an unrelated title even for the correct artist', () => {
    const picked = pickResolvedTrack(
      [track('5', 'Warwick Avenue', 'duffy-id', 'Duffy')],
      'Duffy',
      'Mercy',
    );

    expect(picked).toBeNull();
  });
});

describe('pickResolvedTrack across scripts', () => {
  const pick = (
    artistName: string,
    title: string,
    candidates: Array<[artistName: string, title: string]>,
    options?: { requireArtistNameMatch?: boolean },
  ) =>
    pickResolvedTrack(
      candidates.map(([artist, name], index) =>
        track(`t${index}`, name, `a-${artist}`, artist),
      ),
      artistName,
      title,
      options,
    );

  it.each([
    [
      'another Cyrillic artist and song',
      'Кино',
      'Группа крови',
      'Алиса',
      'Трасса Е',
    ],
    [
      'another Cyrillic artist, same title',
      'Кино',
      'Группа крови',
      'Алиса',
      'Группа крови',
    ],
    [
      'the same artist, another Cyrillic song',
      'Кино',
      'Группа крови',
      'Кино',
      'Звезда по имени Солнце',
    ],
    [
      'a Japanese title for a Latin request',
      'YOASOBI',
      'Idol',
      'YOASOBI',
      '群青',
    ],
    [
      'a Latin title for a Japanese request',
      'YOASOBI',
      '群青',
      'YOASOBI',
      'Idol',
    ],
    [
      'a symbol title for a Latin request',
      'Radiohead',
      'Creep',
      'Radiohead',
      '!!!',
    ],
    ['another Japanese song', 'YOASOBI', '夜に駆ける', 'YOASOBI', '怪物'],
    [
      'a longer title without a word boundary',
      '椎名林檎',
      '群青',
      '椎名林檎',
      '群青日和',
    ],
    ['a Hangul syllable sharing leading jamo', '아이유', '가', '아이유', '강'],
    ['another Korean artist', '아이유', '밤편지', '태연', '밤편지'],
    ['a title differing only in й', 'Кино', 'Мой', 'Кино', 'Мои'],
    ['a title differing only in dakuten', 'YOASOBI', 'かき', 'YOASOBI', 'がき'],
    [
      'a symbol-only artist with other symbols',
      '!!!',
      'Me and Giuliani',
      '???',
      'Me and Giuliani',
    ],
    [
      'a mixed name sharing only its Latin part',
      'DJ Кино',
      'Intro',
      'DJ Алиса',
      'Intro',
    ],
  ])('rejects %s', (_label, artistName, title, foundArtist, foundTitle) => {
    expect(pick(artistName, title, [[foundArtist, foundTitle]])).toBeNull();
  });

  it('rejects another song in an id-scoped pool', () => {
    expect(
      pick('Кино', 'Группа крови', [['Кино', 'Перемен']], {
        requireArtistNameMatch: false,
      }),
    ).toBeNull();
  });

  it.each([
    ['Cyrillic', 'Кино', 'Группа крови', 'Алиса', 'Трасса Е'],
    ['Japanese', 'YOASOBI', '夜に駆ける', 'Ado', '新時代'],
    ['Korean', '아이유', '밤편지', '태연', '만약에'],
    ['Arabic', 'فيروز', 'نسم علينا الهوى', 'أم كلثوم', 'إنت عمري'],
    ['symbol-only artist', '!!!', 'Heart of Hearts', '???', 'Other'],
    ['symbol-only title', 'Radiohead', '???', 'Muse', '!!!'],
  ])(
    'finds the %s track behind a wrong first hit',
    (_label, artistName, title, otherArtist, otherTitle) => {
      const picked = pick(artistName, title, [
        [otherArtist, otherTitle],
        [artistName, title],
      ]);

      expect(picked?.id.getValue()).toBe('t1');
    },
  );

  it.each([
    ['case', 'КИНО', 'ГРУППА КРОВИ', 'Кино', 'Группа крови'],
    ['Unicode composition', 'Кино', 'Мой', 'Кино', 'Мой'.normalize('NFD')],
    ['halfwidth katakana', 'YOASOBI', 'ｱｲﾄﾞﾙ', 'YOASOBI', 'アイドル'],
    [
      'a Cyrillic remaster suffix',
      'Кино',
      'Группа крови',
      'Кино',
      'Группа крови - Remastered 2012',
    ],
    [
      'a Japanese version suffix',
      'YOASOBI',
      '群青',
      'YOASOBI',
      '群青 - From THE FIRST TAKE',
    ],
    ['Latin diacritics', 'Sigur Ros', 'Saeglopur', 'Sigur Rós', 'Saeglopur'],
    ['a bilingual artist name', 'BoA 보아', 'No.1', 'BoA', 'No.1'],
    [
      'a bilingual credit on Spotify',
      'IU',
      'Palette',
      'IU (아이유)',
      'Palette',
    ],
    ['a bilingual title', 'BTS', 'Dynamite (다이너마이트)', 'BTS', 'Dynamite'],
  ])(
    'still matches across %s',
    (_label, artistName, title, foundArtist, foundTitle) => {
      expect(
        pick(artistName, title, [[foundArtist, foundTitle]]),
      ).not.toBeNull();
    },
  );
});

describe('pickResolvedTrack same-name homonyms', () => {
  const arctic = track('a1', 'Hiding Tonight', 'turner-arctic', 'Alex Turner');
  const techno = track('t1', 'Hiding Tonight', 'turner-techno', 'Alex Turner');

  it.each([
    ['in Spotify order', [arctic, techno]],
    ['in reverse order', [techno, arctic]],
  ])('rejects a title two homonyms share %s', (_label, candidates) => {
    expect(
      pickResolvedTrack(candidates, 'Alex Turner', 'Hiding Tonight'),
    ).toBeNull();
  });

  it('rejects a homonym holding only a versioned title', () => {
    const versioned = track(
      't2',
      'Hiding Tonight - Original Mix',
      'turner-techno',
      'Alex Turner',
    );

    expect(
      pickResolvedTrack([arctic, versioned], 'Alex Turner', 'Hiding Tonight'),
    ).toBeNull();
  });

  it('keeps a title only one homonym has', () => {
    const other = track('t3', 'Deep Impact', 'turner-techno', 'Alex Turner');

    expect(
      pickResolvedTrack([other, arctic], 'Alex Turner', 'Hiding Tonight')?.id,
    ).toEqual(arctic.id);
  });

  it('keeps several versions credited to the same artist', () => {
    const live = track(
      'a2',
      'Hiding Tonight - Live',
      'turner-arctic',
      'Alex Turner',
    );

    expect(
      pickResolvedTrack([live, arctic], 'Alex Turner', 'Hiding Tonight')?.id,
    ).toEqual(arctic.id);
  });

  it('rejects non-Latin homonyms sharing a title', () => {
    expect(
      pickResolvedTrack(
        [
          track('k1', 'Группа крови', 'kino-band', 'Кино'),
          track('k2', 'Группа крови', 'kino-dj', 'Кино'),
        ],
        'Кино',
        'Группа крови',
      ),
    ).toBeNull();
  });
});

describe('pickResolvedTrack title identity', () => {
  const pick = (wanted: string, ...found: string[]) =>
    pickResolvedTrack(
      found.map((name, index) => track(`t${index}`, name, 'band', 'Band')),
      'Band',
      wanted,
    )?.name ?? null;

  it.each([
    ['Help', 'Helping Hand'],
    ['Angel', 'Angela'],
    ['Help', 'Help Me Rhonda'],
    ['Helping Hand', 'Help'],
    ['Home', 'Home (Reprise)'],
    ['Home', 'Home - Part 2'],
    ['Home', 'Home, Pt. 2'],
    ['Stay', 'Stay (With Me)'],
    ['Help', 'Help Remastered Feelings'],
    ['Help - Live', 'Help - Remastered'],
  ])('does not resolve %s to %s', (wanted, found) => {
    expect(pick(wanted, found)).toBeNull();
  });

  it.each([
    ['Help', 'Help!'],
    ['Help', 'Help - Remastered 2009'],
    ['Help', 'Help - 2009 Remaster'],
    ['Help', 'Help - Remasterizado 2009'],
    ['Help', 'Help (Live at Wembley)'],
    ['Help', 'Help - En Vivo'],
    ['Help', 'Help [Acoustic]'],
    ['Help', 'Help - Radio Edit'],
    ['Help', 'Help - Original Mix'],
    ['Help', 'Help - Single Version'],
    ['Help', "Help (Taylor's Version)"],
    ['Help', 'Help (25th Anniversary Edition)'],
    ['Help', 'Help (feat. Someone)'],
    ['Help', 'Help feat. Someone'],
    ['Help', 'Help (feat. Someone) - Remastered 2011'],
    ['Help', 'Help - From "The Film"'],
    ['Help - Radio Edit', 'Help'],
    ['Help (feat. Someone)', 'Help'],
  ])('resolves %s to its version %s', (wanted, found) => {
    expect(pick(wanted, found)).toBe(found);
  });

  it('skips a prefix title ranked before the real song', () => {
    expect(pick('Help', 'Helping Hand', 'Help - Mono')).toBe('Help - Mono');
  });

  it('prefers the exact title over a version ranked first', () => {
    expect(pick('Help', 'Help - Remastered 2009', 'Help')).toBe('Help');
  });

  it('skips a karaoke take ranked before the translated title', () => {
    expect(pick('Help', 'Help (カラオケ)', 'Help (助けて)')).toBe(
      'Help (助けて)',
    );
  });

  it('rejects a karaoke take in an id-scoped pool', () => {
    expect(
      pickResolvedTrack(
        [track('k', 'Help (반주)', 'band', 'Band')],
        'Band',
        'Help',
        { requireArtistNameMatch: false },
      ),
    ).toBeNull();
  });

  it.each(['Help (Instrumental Version)', 'Help - Karaoke Version'])(
    'does not resolve Help to %s',
    (found) => {
      expect(pick('Help', found)).toBeNull();
    },
  );

  it.each([
    ['Help (Instrumental Version)', 'Help - Instrumental'],
    ['Help (Karaoke Version)', 'Help - Karaoke'],
  ])('resolves a requested take %s to %s', (wanted, found) => {
    expect(pick(wanted, 'Help', found)).toBe(found);
  });

  it.each(['Help - Acoustic Sketch', 'Help - Original Mix', 'Help Me'])(
    'treats a homonym holding %s as ambiguous',
    (title) => {
      expect(
        pickResolvedTrack(
          [
            track('a', 'Help', 'band', 'Band'),
            track('b', title, 'band-homonym', 'Band'),
          ],
          'Band',
          'Help',
        ),
      ).toBeNull();
    },
  );

  it('does not treat a homonym holding a mid-word prefix title as ambiguous', () => {
    expect(
      pickResolvedTrack(
        [
          track('a', 'Help', 'band', 'Band'),
          track('b', 'Helping Hand', 'band-homonym', 'Band'),
        ],
        'Band',
        'Help',
      )?.id.getValue(),
    ).toBe('a');
  });
});
