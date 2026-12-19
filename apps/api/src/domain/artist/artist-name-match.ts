import { Artist } from '@/domain/artist/artist.entity';
import { primaryArtistName } from '@/domain/discovery/similar-track-query';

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

export const ARTIST_IDENTITY_SEARCH_WINDOW = 10;

const SLASH_ALIAS_SEPARATOR = ' / ';

/**
 * For a name the user wrote. Homonyms keep the provider's ranking; a name that
 * only extends or starts like the query is a different act.
 */
export function pickNamedArtist(
  query: string,
  candidates: readonly Artist[],
): Artist | undefined {
  const key = normalizeArtistName(query);
  if (!key) {
    return undefined;
  }

  return (
    candidates.find(
      (candidate) => normalizeArtistName(candidate.name) === key,
    ) ??
    candidates.find((candidate) => artistNamesMatch(candidate.name, query)) ??
    candidates.find((candidate) => isArtistAlias(query, candidate.name))
  );
}

/**
 * For a name taken from provider evidence, where nobody chose between
 * homonyms: more than one Spotify artist with the name identifies none.
 */
export function pickUnambiguousArtist(
  query: string,
  candidates: readonly Artist[],
): Artist | undefined {
  return onlyArtist(
    candidates.filter((candidate) => artistNamesMatch(candidate.name, query)),
  );
}

/**
 * For a suggested name the user clicked without seeing which Spotify artist it
 * stands for: aliases count, but homonyms identify none, at either tier.
 */
export function pickSuggestedArtist(
  query: string,
  candidates: readonly Artist[],
): Artist | undefined {
  if (candidates.some((candidate) => artistNamesMatch(candidate.name, query))) {
    return pickUnambiguousArtist(query, candidates);
  }

  return onlyArtist(
    candidates.filter((candidate) => isArtistAlias(query, candidate.name)),
  );
}

export type ArtistRejectionCause =
  | 'no_results'
  | 'homonyms'
  | 'alias_only'
  | 'script_mismatch'
  | 'name_mismatch';

export function artistRejectionCause(
  query: string,
  candidateNames: readonly string[],
): ArtistRejectionCause {
  if (candidateNames.length === 0) {
    return 'no_results';
  }
  if (candidateNames.some((name) => artistNamesMatch(name, query))) {
    return 'homonyms';
  }
  if (candidateNames.some((name) => isArtistAlias(query, name))) {
    return 'alias_only';
  }
  const queryIsLatin = !NON_LATIN_LETTER.test(query);
  return candidateNames.every(
    (name) => !NON_LATIN_LETTER.test(name) !== queryIsLatin,
  )
    ? 'script_mismatch'
    : 'name_mismatch';
}

function onlyArtist(matches: readonly Artist[]): Artist | undefined {
  const ids = new Set(matches.map((candidate) => candidate.id.getValue()));
  return ids.size === 1 ? matches[0] : undefined;
}

function isArtistAlias(query: string, candidateName: string): boolean {
  return (
    [...slashAliases(query), primaryArtistName(query)].some((alias) =>
      artistNamesMatch(alias, candidateName),
    ) ||
    slashAliases(candidateName).some((alias) => artistNamesMatch(alias, query))
  );
}

function slashAliases(name: string): string[] {
  return name.includes(SLASH_ALIAS_SEPARATOR)
    ? name.split(SLASH_ALIAS_SEPARATOR)
    : [];
}
