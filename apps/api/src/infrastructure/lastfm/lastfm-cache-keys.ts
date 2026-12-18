/** Every cache entry holding Last.fm data lives under this prefix. */
export const LASTFM_CACHE_PREFIX = 'melofuse:lastfm';

export type LastFmCacheKind =
  | 'similar-v3'
  | 'similar-tracks-v4'
  | 'tag-artists'
  | 'tag-tracks'
  | 'artist-tracks'
  | 'artist-tags';

/** Namespaces whose older entries stored image URLs. */
export const LASTFM_IMAGE_CACHE_KINDS: readonly LastFmCacheKind[] = [
  'similar-v3',
  'similar-tracks-v4',
  'tag-artists',
];

/** Bookkeeping of the size bound; holds cache key names, no values. */
export const LASTFM_CACHE_INDEX_PREFIX = 'melofuse:lastfm-cache-index';

export type LastFmCacheIndex = {
  expiry: string;
  sizes: string;
  total: string;
};

export function lastFmCacheIndex(
  prefix: string = LASTFM_CACHE_INDEX_PREFIX,
): LastFmCacheIndex {
  return {
    expiry: `${prefix}:expiry`,
    sizes: `${prefix}:sizes`,
    total: `${prefix}:total`,
  };
}

export function lastFmCacheKey(kind: LastFmCacheKind, suffix: string): string {
  return `${LASTFM_CACHE_PREFIX}:${kind}:${suffix}`;
}
