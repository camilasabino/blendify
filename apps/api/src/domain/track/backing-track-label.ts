export type BackingTrack = 'karaoke' | 'instrumental';

const KARAOKE =
  /(?<!\p{L})(?:karaoke|playback)(?!\p{L})|カラオケ|からおけ|노래방|караоке|καραόκε|קריוקי|كاريوكي/gu;
const INSTRUMENTAL =
  /(?<!\p{L})(?:instrumentale?s?|strumentale|backing track|off vocal|minus one|インスト|минус)(?!\p{L})|オフボーカル|インストゥ?ルメンタル|伴奏|纯音乐|純音樂|純音楽|반주|инструментал\p{Script=Cyrillic}*|минусовка|ορχηστρικ\p{Script=Greek}*|אינסטרומנטלי/gu;
const SAME_TAKE_WORDS =
  /(?<!\p{L})(?:version|versao|ver|mix|edit|track|remaster(?:ed|izado|izada)?|версия)(?!\p{L})|バージョン|ヴァージョン|버전|版/gu;
const CREDIT = /^\s*(?:feat|ft|featuring|from)\b/i;
const VENUE_LABEL =
  /^(?:live (?:at|from|in|on)|en vivo (?:en|desde)|en directo (?:en|desde)|ao vivo (?:em|no|na)) /;
const REMIXER_LABEL = / remix$/;
const ANY_BACKING_TRACK = new RegExp(
  `${KARAOKE.source}|${INSTRUMENTAL.source}`,
  'gu',
);
const DESCRIBES_THE_TAKE = new RegExp(
  `^(?:remix(?!\\p{L})|${SAME_TAKE_WORDS.source}|${ANY_BACKING_TRACK.source})`,
  'u',
);

const WORD_DOT_INSIDE_KATAKANA =
  /(?<=[\p{Script=Katakana}ー])・(?=[\p{Script=Katakana}ー])/gu;
const LATIN_DIACRITICS = /(?<=\p{Script=Latin})[\u0300-\u036f]+/gu;
const NON_LETTER_RUNS = /[^\p{L}\p{M}]+/gu;

export function foldLabel(label: string): string {
  return label
    .normalize('NFKC')
    .toLowerCase()
    .normalize('NFD')
    .replace(LATIN_DIACRITICS, '')
    .normalize('NFC')
    .replace(WORD_DOT_INSIDE_KATAKANA, '')
    .replace(NON_LETTER_RUNS, ' ')
    .trim();
}

/**
 * Credits name people and sources, so their words say nothing about the take.
 * The same goes for a word inside a venue or remixer name.
 */
export function mentionsBackingTrack(label: string): boolean {
  if (CREDIT.test(label)) {
    return false;
  }

  const folded = foldLabel(label);
  const mayHoldAName = VENUE_LABEL.test(folded) || REMIXER_LABEL.test(folded);
  return [...folded.matchAll(ANY_BACKING_TRACK)].some((match) => {
    const after = folded.slice(match.index + match[0].length).trim();
    return !mayHoldAName || !after || DESCRIBES_THE_TAKE.test(after);
  });
}

/** The kind of take, only when the label says nothing else. */
export function backingTrackLabel(label: string): BackingTrack | null {
  const folded = foldLabel(label);
  const rest = folded
    .replace(KARAOKE, '')
    .replace(INSTRUMENTAL, '')
    .replace(SAME_TAKE_WORDS, '');
  return rest.trim() ? null : backingTrackIn(folded);
}

function backingTrackIn(folded: string): BackingTrack | null {
  if (folded.search(KARAOKE) !== -1) {
    return 'karaoke';
  }
  return folded.search(INSTRUMENTAL) === -1 ? null : 'instrumental';
}
