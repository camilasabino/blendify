import { normalizeArtistName } from '@/domain/artist/artist-name-match';

const DASH_SEPARATORS = [' - ', ' – ', ' — '] as const;
const BRACKETS: Record<string, string> = { ')': '(', ']': '[' };
const UNBRACKETED_FEAT_CREDIT = /\s+(?:feat|ft)\.\s.*$/i;
const NON_LATIN_LETTER = /(?!\p{Script=Latin})\p{L}/u;
const LATIN_LETTER = /\p{Script=Latin}/u;
const LATIN_LETTER_OR_NUMBER = /[\p{Script=Latin}\p{N}]/u;

const VERSION_QUALIFIERS: readonly RegExp[] = [
  /^(?:feat|ft|featuring)\b/,
  /^from\b/,
  /\bremaster(?:ed|izado|izada|ise|isee)?\b/,
  /^live(?: (?:at|from|in|on)\b.*| (?:version|recording|performance|session|take|edit))?(?: \d{4})?$/,
  /^(?:en vivo|ao vivo|en directo|unplugged)\b/,
  /(?:^| )(?:mix|remix|edit|version|versao|demo|single|mono|stereo|acoustic|acustico|acustica|extended)(?: \d{4})?$/,
  /^(?:\d+(?:st|nd|rd|th) )?anniversary(?: (?:edition|version|mix))?$/,
  /^deluxe(?: (?:edition|version))?$/,
  /^bonus track$/,
];

/**
 * Whether a catalog title is the requested song. Beyond equal keys, only a
 * recognized trailing qualifier may be missing from one side: `Help` is
 * `Help - Remastered`, never `Helping Hand` or `Help Me`.
 */
export function trackTitlesMatch(found: string, wanted: string): boolean {
  const foundKey = normalizeArtistName(found);
  const wantedKey = normalizeArtistName(wanted);
  if (!foundKey || !wantedKey) {
    return false;
  }

  return (
    foundKey === wantedKey ||
    normalizeArtistName(withoutQualifiers(found)) === wantedKey ||
    foundKey === normalizeArtistName(withoutQualifiers(wanted))
  );
}

/**
 * Deliberately broader than `trackTitlesMatch`: it only decides whether a
 * homonym's track makes a resolution ambiguous, so a false positive drops a
 * candidate and a false negative could credit the wrong act.
 */
export function trackTitlesMayCollide(left: string, right: string): boolean {
  const leftKey = normalizeArtistName(left);
  const rightKey = normalizeArtistName(right);
  if (!leftKey || !rightKey) {
    return false;
  }

  const [shorter, longer] =
    leftKey.length <= rightKey.length
      ? [leftKey, rightKey]
      : [rightKey, leftKey];
  return shorter === longer || longer.startsWith(`${shorter} `);
}

function withoutQualifiers(title: string): string {
  let current = title.normalize('NFKC').trim();
  for (;;) {
    const next = withoutTrailingQualifier(current);
    if (next === null) {
      return current;
    }
    current = next;
  }
}

function withoutTrailingQualifier(title: string): string | null {
  const feat = UNBRACKETED_FEAT_CREDIT.exec(title);
  if (feat && feat.index > 0) {
    return title.slice(0, feat.index);
  }

  const trailing = trailingSegment(title);
  if (!trailing || !trailing.head) {
    return null;
  }
  return isVersionQualifier(trailing.text) ||
    isTranslation(trailing.text, trailing.head)
    ? trailing.head
    : null;
}

function trailingSegment(title: string): { head: string; text: string } | null {
  const open = BRACKETS[title.at(-1) ?? ''];
  if (open) {
    const index = title.lastIndexOf(open);
    return index > 0
      ? { head: title.slice(0, index).trim(), text: title.slice(index + 1, -1) }
      : null;
  }

  let index = -1;
  let length = 0;
  for (const separator of DASH_SEPARATORS) {
    const found = title.lastIndexOf(separator);
    if (found > index) {
      index = found;
      length = separator.length;
    }
  }
  return index > 0
    ? { head: title.slice(0, index).trim(), text: title.slice(index + length) }
    : null;
}

function isVersionQualifier(text: string): boolean {
  const folded = text
    .normalize('NFKD')
    .replace(/[\u0300-\u036f]/g, '')
    .toLowerCase()
    .replace(/[^\p{L}\p{N}]+/gu, ' ')
    .trim();
  return VERSION_QUALIFIERS.some((pattern) => pattern.test(folded));
}

function isTranslation(text: string, head: string): boolean {
  return (
    NON_LATIN_LETTER.test(text) &&
    !LATIN_LETTER_OR_NUMBER.test(text) &&
    LATIN_LETTER.test(head)
  );
}
