import { normalizeArtistName } from '@/domain/artist/artist-name-match';
import {
  backingTrackLabel,
  mentionsBackingTrack,
  type BackingTrack,
} from './backing-track-label';
import {
  isLiveAcousticOrRemixLabel,
  namesAnotherRecording,
} from './non-latin-variant-label';

const DASH_SEPARATORS = [' - ', ' – ', ' — '] as const;
const BRACKETS: Record<string, string> = { ')': '(', ']': '[' };
const UNBRACKETED_FEAT_CREDIT = /\s+(?:feat|ft)\.\s.*$/i;
const NON_LATIN_LETTER = /(?!\p{Script=Latin})\p{L}/u;
const LATIN_LETTER = /\p{Script=Latin}/u;
const LATIN_LETTER_OR_NUMBER = /[\p{Script=Latin}\p{N}]/u;
const LABEL_BOUNDARY = /[()[\]]| [-–—] /;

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
 * `Help - Remastered`, never `Helping Hand` or `Help Me`. A karaoke or
 * instrumental take only answers a request for that same kind of take.
 */
export function trackTitlesMatch(found: string, wanted: string): boolean {
  const foundKey = normalizeArtistName(found);
  const wantedKey = normalizeArtistName(wanted);
  if (!foundKey || !wantedKey) {
    return false;
  }

  if (foundKey === wantedKey) {
    return true;
  }

  const foundTake = splitBackingTrack(found.normalize('NFKC').trim());
  const wantedTake = splitBackingTrack(wanted.normalize('NFKC').trim());
  const foundBase = normalizeArtistName(foundTake.title);
  const wantedBase = normalizeArtistName(wantedTake.title);
  return (
    foundTake.backing === wantedTake.backing &&
    (foundBase === wantedBase ||
      normalizeArtistName(withoutQualifiers(foundTake.title)) === wantedBase ||
      foundBase === normalizeArtistName(withoutQualifiers(wantedTake.title)))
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

function splitBackingTrack(title: string): {
  title: string;
  backing: BackingTrack | null;
} {
  const unchanged = { title, backing: null };
  const trailing = trailingSegment(title);
  if (!trailing || !trailing.head) {
    return unchanged;
  }

  const backing = backingTrackLabel(trailing.text);
  if (backing) {
    return { title: trailing.head, backing };
  }
  if (withoutTrailingQualifier(title) !== trailing.head) {
    return unchanged;
  }

  const inner = splitBackingTrack(trailing.head);
  return inner.backing
    ? {
        title: inner.title + title.slice(trailing.head.length),
        backing: inner.backing,
      }
    : unchanged;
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
  const trailing = trailingSegment(title);
  if (trailing && mentionsBackingTrack(trailing.text)) {
    return null;
  }

  const feat = UNBRACKETED_FEAT_CREDIT.exec(title);
  if (feat && feat.index > 0 && !labelsBackingTrack(feat[0])) {
    return title.slice(0, feat.index);
  }

  if (!trailing || !trailing.head) {
    return null;
  }
  return isVersionQualifier(trailing.text) ||
    isTranslation(trailing.text, trailing.head)
    ? trailing.head
    : null;
}

function labelsBackingTrack(featTail: string): boolean {
  return featTail.split(LABEL_BOUNDARY).slice(1).some(mentionsBackingTrack);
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
  return (
    VERSION_QUALIFIERS.some((pattern) => pattern.test(folded)) ||
    isLiveAcousticOrRemixLabel(text)
  );
}

function isTranslation(text: string, head: string): boolean {
  return (
    NON_LATIN_LETTER.test(text) &&
    !LATIN_LETTER_OR_NUMBER.test(text) &&
    !namesAnotherRecording(text) &&
    LATIN_LETTER.test(head)
  );
}
