import { trackTitlesMatch } from './track-title-match';

describe('trackTitlesMatch trailing translations', () => {
  it.each([
    ['Sukiyaki (上を向いて歩こう)', 'Sukiyaki'],
    ['Yoru ni Kakeru（夜に駆ける）', 'Yoru ni Kakeru'],
    ['Dynamite (다이너마이트)', 'Dynamite'],
    ['Dynamite - 다이너마이트', 'Dynamite'],
    ['Blood Type (Группа крови)', 'Blood Type'],
    ['Fairytale (童話)', 'Fairytale'],
    ['Zorbas (Ζορμπάς)', 'Zorbas'],
    ['Hallelujah (הללויה)', 'Hallelujah'],
    ['My Life (حياتي)', 'My Life'],
    ['Piano Man (ピアノ・マン)', 'Piano Man'],
    ['Long Live (ロング・ライヴ)', 'Long Live'],
    ['Part of Me (パート・オブ・ミー)', 'Part of Me'],
    ['Cover Me (カバー・ミー)', 'Cover Me'],
    ['Install (インストール)', 'Install'],
    ['Sukiyaki (リマスター)', 'Sukiyaki'],
    ['Sukiyaki (オリジナル・バージョン)', 'Sukiyaki'],
    ['Sukiyaki (シングル版)', 'Sukiyaki'],
    ['Dynamite (싱글 버전)', 'Dynamite'],
    ['Blood Type (альбомная версия)', 'Blood Type'],
  ])('reads %s as a translation or edition of %s', (title, wanted) => {
    expect(trackTitlesMatch(title, wanted)).toBe(true);
    expect(trackTitlesMatch(wanted, title)).toBe(true);
  });

  it.each([
    'カラオケ',
    'からおけ',
    'インスト',
    'インストゥルメンタル',
    'インストルメンタル',
    'オフボーカル',
    'オフ・ボーカル',
    '伴奏',
    '上を向いて歩こう・カラオケ',
    'カラオケ Version',
    'インストゥルメンタル Remastered',
    '纯音乐',
    '純音樂',
    '반주',
    '노래방 버전',
    'караоке',
    'инструментал',
    'инструментальная версия',
    'минус',
    'минусовка',
    'καραόκε',
    'ορχηστρικό',
    'קריוקי',
    'אינסטרומנטלי',
    'كاريوكي',
  ])('does not treat the backing track (%s) as the song', (label) => {
    expect(trackTitlesMatch(`Sukiyaki (${label})`, 'Sukiyaki')).toBe(false);
    expect(trackTitlesMatch('Sukiyaki', `Sukiyaki (${label})`)).toBe(false);
  });

  it.each([
    'ピアノ',
    'オルゴール',
    '上を向いて歩こう ライブ',
    'ピアノ・バージョン',
    '日本語版',
    'カバー',
    '钢琴版',
    '翻唱版',
    '일본어 버전',
    'кавер',
    'акустическая версия',
    'ライブ 2',
    '続編 リミックス',
    '第二章 リミックス',
  ])('does not treat another recording (%s) as the song', (label) => {
    expect(trackTitlesMatch(`Sukiyaki (${label})`, 'Sukiyaki')).toBe(false);
  });

  it.each([
    'Reprise 続編',
    '第2章',
    '第二章',
    '続編',
    '後編',
    'パート・ツー',
    '续集',
    '續集',
    '第二部',
    '下篇',
    '속편',
    'часть вторая',
    'вторая часть',
    'продолжение',
  ])('does not treat a sequel or part (%s) as the song', (label) => {
    expect(trackTitlesMatch(`Sukiyaki (${label})`, 'Sukiyaki')).toBe(false);
  });

  it.each(['Sukiyaki - カラオケ', 'Sukiyaki (カラオケ) - Remastered'])(
    'does not treat %s as the plain title',
    (title) => {
      expect(trackTitlesMatch(title, 'Sukiyaki')).toBe(false);
    },
  );

  it('still matches a requested variant by its own title', () => {
    expect(trackTitlesMatch('Sukiyaki (カラオケ)', 'Sukiyaki (カラオケ)')).toBe(
      true,
    );
  });
});

describe('trackTitlesMatch backing tracks', () => {
  it.each([
    'Instrumental Version',
    'Karaoke Version',
    'Instrumental',
    'Karaoke',
    'Instrumental Mix',
    'Instrumental - Remastered 2011',
    'Karaoke Version Remastered',
    'Versión Karaoke',
    'Versão Karaokê',
    'Version instrumentale',
    'Playback Version',
    'Off Vocal Version',
    'Piano Instrumental Version',
    'Karaoke Version by Sing King',
    'In the Style of Adele - Karaoke Version',
  ])('does not equate the song with its (%s) take', (label) => {
    for (const take of [`Hello (${label})`, `Hello - ${label}`]) {
      expect(trackTitlesMatch(take, 'Hello')).toBe(false);
      expect(trackTitlesMatch('Hello', take)).toBe(false);
    }
  });

  it.each([
    'Hello (Karaoke Version) - Remastered',
    'Hello - Instrumental (Remastered)',
    'Hello (Instrumental) (feat. Someone)',
    'Hello feat. Someone - Instrumental',
    'Hello feat. Someone - Instrumental - Remastered',
    'Hello ft. Someone (Karaoke Version)',
  ])('does not hide the take behind another qualifier in %s', (take) => {
    expect(trackTitlesMatch(take, 'Hello')).toBe(false);
    expect(trackTitlesMatch('Hello', take)).toBe(false);
  });

  it.each([
    ['Hello - Instrumental', 'Hello (Instrumental)'],
    ['Hello - Instrumental', 'Hello (Instrumental Version)'],
    ['Hello (Instrumental Version) - Remastered', 'Hello (Instrumental)'],
    ['Hello - Remastered - Instrumental', 'Hello (Instrumental)'],
    ['Hello feat. Someone - Instrumental', 'Hello (Instrumental)'],
    ['Hello (インストゥルメンタル)', 'Hello (Instrumental Version)'],
    ['Hello (伴奏版)', 'Hello - Instrumental'],
    ['Hello (Instrumental Version)', 'Hello (инструментальная версия)'],
    ['Hello (カラオケ)', 'Hello - Karaoke Version'],
    ['Hello (Karaoke)', 'Hello (Versión Karaoke)'],
    ['Hello (Karaoke Instrumental Version)', 'Hello (Karaoke)'],
  ])('resolves the requested take: %s for %s', (title, wanted) => {
    expect(trackTitlesMatch(title, wanted)).toBe(true);
    expect(trackTitlesMatch(wanted, title)).toBe(true);
  });

  it.each([
    ['Hello (Instrumental)', 'Hello (Karaoke)'],
    ['Hello (Karaoke Version)', 'Hello (Instrumental Version)'],
    ['Hello - Instrumental', 'Goodbye (Instrumental)'],
    ['Hello (Piano Instrumental Version)', 'Hello (Instrumental)'],
  ])('keeps %s apart from %s', (title, wanted) => {
    expect(trackTitlesMatch(title, wanted)).toBe(false);
    expect(trackTitlesMatch(wanted, title)).toBe(false);
  });

  it.each([
    ['Karaoke', 'Karaoke'],
    ['Karaoke - Remastered', 'Karaoke'],
    ['Instrumental (Live)', 'Instrumental'],
    ['Karaoke Queen (Radio Edit)', 'Karaoke Queen'],
    ['My Karaoke (カラオケの女王)', 'My Karaoke (カラオケの女王)'],
    ['Hello (feat. The Karaoke Kid)', 'Hello'],
    ['Hello feat. The Instrumentals', 'Hello'],
    ['Hello (From "Karaoke Night")', 'Hello'],
  ])('keeps a legitimate title with those words: %s', (title, wanted) => {
    expect(trackTitlesMatch(title, wanted)).toBe(true);
  });
});

describe('trackTitlesMatch live, acoustic and remix in other scripts', () => {
  it.each([
    'ライブ',
    'ライヴ版',
    'ライブ音源',
    'ライブ・バージョン',
    'ライブ 2019',
    '라이브',
    '现场版',
    '北京现场',
    'アコースティック',
    '어쿠스틱 버전',
    'リミックス',
    '리믹스',
    'ремикс',
    '田中 リミックス',
  ])('treats (%s) like its Latin equivalent', (label) => {
    for (const [title, wanted] of [
      [`Sukiyaki (${label})`, 'Sukiyaki'],
      [`Sukiyaki - ${label}`, 'Sukiyaki'],
      [`上を向いて歩こう (${label})`, '上を向いて歩こう'],
    ]) {
      expect(trackTitlesMatch(title, wanted)).toBe(true);
      expect(trackTitlesMatch(wanted, title)).toBe(true);
    }
  });

  it('keeps the take requirement', () => {
    expect(trackTitlesMatch('Hello (カラオケ) (ライブ)', 'Hello')).toBe(false);
    expect(
      trackTitlesMatch('Hello - Instrumental (ライブ)', 'Hello (Instrumental)'),
    ).toBe(true);
  });

  it('keeps two different qualifiers apart', () => {
    expect(trackTitlesMatch('Hello (ライブ)', 'Hello (リミックス)')).toBe(
      false,
    );
  });
});

describe('trackTitlesMatch names holding a backing track word', () => {
  it.each([
    'Karaoke Kid Remix',
    'The Instrumental Brothers Remix',
    'Live at the Karaoke Bar',
    'Live from Karaoke Night',
    'En vivo en Karaoke Bar',
    'Ao Vivo no Karaoke Club',
  ])('reads (%s) as a qualifier of the song', (label) => {
    expect(trackTitlesMatch(`Hello (${label})`, 'Hello')).toBe(true);
    expect(trackTitlesMatch('Hello', `Hello - ${label}`)).toBe(true);
  });

  it.each([
    'Karaoke Remix',
    'Instrumental Version Remix',
    'Karaoke Instrumental Remix',
    'Instrumental Radio Edit',
    'Instrumental Club Mix',
    'Live at Wembley Instrumental',
    'Live in Tokyo Karaoke Version',
  ])('still reads (%s) as a backing track', (label) => {
    expect(trackTitlesMatch(`Hello (${label})`, 'Hello')).toBe(false);
    expect(trackTitlesMatch('Hello', `Hello - ${label}`)).toBe(false);
  });
});
