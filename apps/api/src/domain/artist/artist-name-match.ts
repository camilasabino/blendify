import { Artist } from '@/domain/artist/artist.entity';
import { artistNameVariants } from '@/domain/discovery/similar-track-query';

const LETTER_OR_NUMBER = /[\p{L}\p{N}]/u;
const LATIN_LETTER = /\p{Script=Latin}/u;
const NON_LATIN_LETTER = /(?!\p{Script=Latin})\p{L}/u;
const FOLDABLE_ACCENTS =
  /(?<!\p{Script=Cyrillic}[\u0300-\u036f]*)[\u0300-\u036f]+/gu;
const VARIATION_SELECTORS = /\p{Variation_Selector}+/gu;
const WORD_SEPARATORS = /(?:[^\p{L}\p{N}\p{Mn}\p{Mc}]|[\u02b0-\u02ff])+/gu;
const SYMBOL_KEY_IGNORED = /[\s\p{M}\p{Cf}]+/gu;

export function normalizeArtistName(name: string): string {
  const decomposed = name.normalize('NFKD').toLowerCase();
  if (!LETTER_OR_NUMBER.test(decomposed)) {
    return decomposed.replace(SYMBOL_KEY_IGNORED, '');
  }

  return decomposed
    .replace(FOLDABLE_ACCENTS, '')
    .replace(VARIATION_SELECTORS, '')
    .replaceAll('&', 'and')
    .normalize('NFC')
    .replace(WORD_SEPARATORS, ' ')
    .trim();
}

export function artistNamesMatch(left: string, right: string): boolean {
  const leftKey = normalizeArtistName(left);
  const rightKey = normalizeArtistName(right);
  if (!leftKey || !rightKey) {
    return false;
  }

  return (
    leftKey === rightKey ||
    leftKey === latinWords(rightKey) ||
    latinWords(leftKey) === rightKey
  );
}

function latinWords(key: string): string | null {
  const words = key.split(' ').filter((word) => !NON_LATIN_LETTER.test(word));
  const latin = words.join(' ');
  return LATIN_LETTER.test(latin) ? latin : null;
}

export function areNameKeysPrefixCompatible(
  left: string,
  right: string,
): boolean {
  if (!LETTER_OR_NUMBER.test(left) || !LETTER_OR_NUMBER.test(right)) {
    return false;
  }

  const [shorter, longer] =
    left.length <= right.length ? [left, right] : [right, left];
  if (!longer.startsWith(shorter)) {
    return false;
  }

  return (
    !NON_LATIN_LETTER.test(longer) ||
    longer.length === shorter.length ||
    longer[shorter.length] === ' '
  );
}

export function pickBestArtistMatch(
  query: string,
  candidates: Artist[],
): Artist | undefined {
  return (
    pickStrictArtistMatch(query, candidates) ??
    candidates.find((candidate) => shareArtistAlias(query, candidate.name))
  );
}

function shareArtistAlias(left: string, right: string): boolean {
  return artistNameVariants(left).some((leftVariant) =>
    artistNameVariants(right).some((rightVariant) =>
      artistNamesMatch(leftVariant, rightVariant),
    ),
  );
}

export function pickStrictArtistMatch(
  query: string,
  candidates: Artist[],
): Artist | undefined {
  if (candidates.length === 0) {
    return undefined;
  }

  const q = normalizeArtistName(query);
  if (!q) {
    return undefined;
  }

  const exact = candidates.find(
    (candidate) => normalizeArtistName(candidate.name) === q,
  );
  if (exact) {
    return exact;
  }

  return candidates.find((candidate) => {
    return areNameKeysPrefixCompatible(normalizeArtistName(candidate.name), q);
  });
}

export function pickUniqueArtistMatch(
  query: string,
  candidates: Artist[],
): Artist | undefined {
  const q = normalizeArtistName(query);
  if (!q) {
    return undefined;
  }

  const exact = distinctArtists(
    candidates.filter((candidate) => normalizeArtistName(candidate.name) === q),
  );
  if (exact.length > 0) {
    return exact.length === 1 ? exact[0] : undefined;
  }

  const compatible = distinctArtists(
    candidates.filter((candidate) =>
      areNameKeysPrefixCompatible(normalizeArtistName(candidate.name), q),
    ),
  );
  return compatible.length === 1 ? compatible[0] : undefined;
}

function distinctArtists(artists: Artist[]): Artist[] {
  const byId = new Map<string, Artist>();
  for (const artist of artists) {
    byId.set(artist.id.getValue(), byId.get(artist.id.getValue()) ?? artist);
  }
  return [...byId.values()];
}
