import type Redis from 'ioredis';
import { parseLastFmEnabled } from '@/config/lastfm.config';
import { AI_SESSION_KEY_PREFIX } from '@/infrastructure/ai/redis-ai-session.repository';
import { PREVIEW_KEY_PREFIX } from '@/infrastructure/preview/redis-spotify-preview.repository';
import {
  LASTFM_CACHE_INDEX_PREFIX,
  LASTFM_CACHE_PREFIX,
  LASTFM_IMAGE_CACHE_KINDS,
  lastFmCacheIndex,
  lastFmCacheKey,
  type LastFmCacheIndex,
} from './lastfm-cache-keys';
import { LASTFM_CACHE_REMOVE_SCRIPT } from './lastfm-cache.scripts';

const SCAN_COUNT = 500;
const DELETE_CHUNK_SIZE = 500;
/** Publication status and Spotify link, which hold no Last.fm data. */
const PREVIEW_PUBLICATION_SUFFIXES = [':destination', ':claim'];

/**
 * `images` removes the namespaces that once stored image URLs and may run while
 * Last.fm is on. `termination` removes everything obtained or derived from
 * Last.fm and needs the kill switch.
 */
export const LASTFM_PURGE_SCOPES = ['images', 'termination'] as const;
export type LastFmPurgeScope = (typeof LASTFM_PURGE_SCOPES)[number];

export type LastFmPurgeTarget = {
  namespace: string;
  match: string;
  keepSuffixes?: readonly string[];
  /** Size accounting to release together with each deleted entry. */
  index?: LastFmCacheIndex;
};

export type LastFmPurgeCount = {
  namespace: string;
  keys: number;
  bytes: number;
  remaining: number;
};

export function lastFmPurgeTargets(
  scope: LastFmPurgeScope,
): LastFmPurgeTarget[] {
  if (scope === 'images') {
    return LASTFM_IMAGE_CACHE_KINDS.map((kind) => ({
      namespace: kind,
      match: `${lastFmCacheKey(kind, '')}*`,
      index: lastFmCacheIndex(),
    }));
  }
  return [
    { namespace: 'lastfm-cache', match: `${LASTFM_CACHE_PREFIX}:*` },
    {
      namespace: 'lastfm-cache-index',
      match: `${LASTFM_CACHE_INDEX_PREFIX}:*`,
    },
    {
      namespace: 'spotify-previews',
      match: `${PREVIEW_KEY_PREFIX}:*`,
      keepSuffixes: PREVIEW_PUBLICATION_SUFFIXES,
    },
    { namespace: 'ai-sessions', match: `${AI_SESSION_KEY_PREFIX}:*` },
  ];
}

/** Deletes only keys matching the given targets; running it again is a no-op. */
export async function purgeLastFmData(
  client: Redis,
  targets: readonly LastFmPurgeTarget[],
  options: { dryRun: boolean },
): Promise<LastFmPurgeCount[]> {
  const counts: LastFmPurgeCount[] = [];
  for (const target of targets) {
    const keys = await matchingKeys(client, target);
    const bytes = await sizeOf(client, keys);
    if (!options.dryRun) {
      await remove(client, keys, target.index);
    }
    counts.push({
      namespace: target.namespace,
      keys: keys.length,
      bytes,
      remaining: options.dryRun
        ? keys.length
        : (await matchingKeys(client, target)).length,
    });
  }
  return counts;
}

export type LastFmPurgeCommand = {
  scope: LastFmPurgeScope;
  dryRun: boolean;
};

export function parseLastFmPurgeCommand(
  argv: readonly string[],
  env: Record<string, string | undefined>,
): LastFmPurgeCommand {
  const scope = LASTFM_PURGE_SCOPES.find((value) =>
    argv.includes(`--scope=${value}`),
  );
  const dryRun = argv.includes('--dry-run');
  const confirm = argv.includes('--confirm');
  if (!scope || dryRun === confirm || argv.length !== 2) {
    throw new Error(
      'Usage: lastfm-purge --scope=images|termination (--dry-run | --confirm)',
    );
  }
  if (
    scope === 'termination' &&
    confirm &&
    parseLastFmEnabled(env.LASTFM_ENABLED)
  ) {
    throw new Error(
      'Last.fm is still enabled: set LASTFM_ENABLED=false and redeploy first',
    );
  }
  return { scope, dryRun };
}

async function remove(
  client: Redis,
  keys: readonly string[],
  index: LastFmCacheIndex | undefined,
): Promise<void> {
  for (let i = 0; i < keys.length; i += DELETE_CHUNK_SIZE) {
    const chunk = keys.slice(i, i + DELETE_CHUNK_SIZE);
    if (!index) {
      await client.unlink(...chunk);
      continue;
    }
    await Promise.all(
      chunk.map((key) =>
        client.eval(
          LASTFM_CACHE_REMOVE_SCRIPT,
          4,
          key,
          index.expiry,
          index.sizes,
          index.total,
        ),
      ),
    );
  }
}

async function matchingKeys(
  client: Redis,
  target: LastFmPurgeTarget,
): Promise<string[]> {
  const found = new Set<string>();
  let cursor = '0';
  do {
    const [next, keys] = await client.scan(
      cursor,
      'MATCH',
      target.match,
      'COUNT',
      SCAN_COUNT,
    );
    cursor = next;
    for (const key of keys) {
      if (!target.keepSuffixes?.some((suffix) => key.endsWith(suffix))) {
        found.add(key);
      }
    }
  } while (cursor !== '0');
  return [...found];
}

async function sizeOf(client: Redis, keys: readonly string[]): Promise<number> {
  let bytes = 0;
  for (let i = 0; i < keys.length; i += DELETE_CHUNK_SIZE) {
    const sizes = await Promise.all(
      keys
        .slice(i, i + DELETE_CHUNK_SIZE)
        .map((key) => client.memory('USAGE', key)),
    );
    bytes += sizes.reduce<number>(
      (total, size) => total + Number(size ?? 0),
      0,
    );
  }
  return bytes;
}
