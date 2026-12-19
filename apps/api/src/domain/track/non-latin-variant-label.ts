import { foldLabel } from './backing-track-label';

const LIVE_WORDS: ReadonlySet<string> = new Set([
  'ライブ',
  'ライヴ',
  'ライブ音源',
  '라이브',
]);
const REMIX_OR_ACOUSTIC_WORDS: ReadonlySet<string> = new Set([
  'リミックス',
  '리믹스',
  'ремикс',
  'アコースティック',
  '어쿠스틱',
]);
const SEQUEL_WORDS: ReadonlySet<string> = new Set([
  '続編',
  '続き',
  '前編',
  '後編',
  '完結編',
  '续集',
  '續集',
  '续篇',
  '續篇',
  '上篇',
  '下篇',
  '前篇',
  '後篇',
  '后篇',
  '속편',
  'продолжение',
]);
const VARIANT_WORDS: ReadonlySet<string> = new Set([
  ...LIVE_WORDS,
  ...REMIX_OR_ACOUSTIC_WORDS,
  ...SEQUEL_WORDS,
  'ピアノ',
  'オルゴール',
  'カバー',
  'セルフカバー',
  '커버',
  'кавер',
  '翻唱',
]);
const LIVE_WORD_ENDING = /(?:现场|現場)$/u;
const NUMBERED_PART =
  /第[一二三四五六七八九十]+[章部篇幕集节節弾話话回]|パート(?:ワン|ツー|スリー|[一二三四五六七八九十])|часть (?:первая|вторая|третья)|(?:первая|вторая|третья) часть/u;

const EDITION_WORD = /(?:版|版本|バージョン|ヴァージョン|버전)$|^версия$/u;
const EDITION_SUFFIX = / ?(?:版本|版|バージョン|ヴァージョン|버전|версия)$/u;
const TRAILING_YEAR = / \d{4}$/;
const SAME_RECORDING_EDITION =
  /^(?:(?:リマスター|シングル|アルバム|オリジナル)(?:版|バージョン|ヴァージョン)|(?:原|原唱|单曲|單曲|专辑|專輯|重制|重製)版|(?:리마스터|싱글|앨범|오리지널)버전|(?:оригинальная|альбомная|сингл|ремастированная)версия)$/u;

/**
 * Nothing can prove that a label in another script translates a title, so this
 * lists what shows it does not. A variant missing here still reads as a
 * translation.
 */
export function namesAnotherRecording(label: string): boolean {
  const folded = foldLabel(label);
  const words = folded.split(' ');
  return (
    NUMBERED_PART.test(folded) ||
    words.some(
      (word) => VARIANT_WORDS.has(word) || LIVE_WORD_ENDING.test(word),
    ) ||
    (words.some((word) => EDITION_WORD.test(word)) &&
      !SAME_RECORDING_EDITION.test(words.join('')))
  );
}

/**
 * Live, acoustic and remix labels name the same song in Latin script, so they
 * do in other scripts too. A live label must be the whole qualifier; a remix or
 * acoustic one may follow a name.
 */
export function isLiveAcousticOrRemixLabel(label: string): boolean {
  if (
    /\p{N}/u.test(label.normalize('NFKC').trim().replace(TRAILING_YEAR, ''))
  ) {
    return false;
  }

  const folded = foldLabel(label).replace(EDITION_SUFFIX, '');
  if (LIVE_WORDS.has(folded) || /^\S*(?:现场|現場)$/u.test(folded)) {
    return true;
  }

  const words = folded.split(' ');
  return (
    REMIX_OR_ACOUSTIC_WORDS.has(words.at(-1) ?? '') &&
    !NUMBERED_PART.test(folded) &&
    !words.some((word) => SEQUEL_WORDS.has(word))
  );
}
