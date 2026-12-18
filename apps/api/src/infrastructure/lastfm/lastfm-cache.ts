import { Logger } from '@nestjs/common';
import type { RedisConnection } from '@/infrastructure/cache/redis-connection';
import { lastFmCacheIndex, type LastFmCacheIndex } from './lastfm-cache-keys';
import { LASTFM_CACHE_WRITE_SCRIPT } from './lastfm-cache.scripts';

// Last.fm API ToS 4.3.4 allows at most 50 MB of its data at any time.
export const LASTFM_CACHE_BUDGET_BYTES = 40 * 1000 * 1000;
const EXPIRED_PRUNE_BATCH = 200;
/** The entry name is stored by the entry itself and by both index structures. */
const KEY_COPIES = 3;

export type LastFmCacheStats = {
  /** `null` while Redis cannot be read. */
  cacheBytes: number | null;
  cacheEntries: number | null;
  cacheEvictions: number;
  cacheOversizedWrites: number;
};

export function lastFmEntrySize(key: string, value: string): number {
  return Buffer.byteLength(value) + KEY_COPIES * Buffer.byteLength(key);
}

/**
 * The only writer of the Last.fm cache. Redis accounts and bounds the bytes
 * atomically for every instance. Without it nothing is cached: per-process
 * copies could not be kept within a shared limit.
 */
export class LastFmCache {
  private readonly logger = new Logger(LastFmCache.name);
  private readonly budgetBytes: number;
  private readonly index: LastFmCacheIndex;
  private evictions = 0;
  private oversizedWrites = 0;

  constructor(
    private readonly connection: Pick<RedisConnection, 'readyClient'>,
    options: { budgetBytes?: number; indexPrefix?: string } = {},
  ) {
    this.budgetBytes = options.budgetBytes ?? LASTFM_CACHE_BUDGET_BYTES;
    this.index = lastFmCacheIndex(options.indexPrefix);
  }

  async getJson<T>(key: string): Promise<T | null> {
    const client = this.connection.readyClient();
    try {
      if (client) {
        const raw = await client.get(key);
        return raw === null ? null : (JSON.parse(raw) as T);
      }
    } catch (error) {
      this.warnRedis('get', error);
    }
    return null;
  }

  async setJson(key: string, value: unknown, ttlMs: number): Promise<void> {
    const encoded = JSON.stringify(value);
    const size = lastFmEntrySize(key, encoded);
    const client = this.connection.readyClient();
    try {
      if (client) {
        const [stored, evicted] = (await client.eval(
          LASTFM_CACHE_WRITE_SCRIPT,
          4,
          key,
          this.index.expiry,
          this.index.sizes,
          this.index.total,
          encoded,
          Math.max(1, Math.ceil(ttlMs)),
          size,
          this.budgetBytes,
          EXPIRED_PRUNE_BATCH,
        )) as [number, number];
        this.evictions += evicted;
        this.oversizedWrites += stored === 1 ? 0 : 1;
      }
    } catch (error) {
      this.warnRedis('set', error);
    }
  }

  /** Counters since the previous call, with the bytes and entries held now. */
  async takeStats(): Promise<LastFmCacheStats> {
    const counters = {
      cacheEvictions: this.evictions,
      cacheOversizedWrites: this.oversizedWrites,
    };
    this.evictions = 0;
    this.oversizedWrites = 0;

    const client = this.connection.readyClient();
    try {
      if (client) {
        const [total, entries] = await Promise.all([
          client.get(this.index.total),
          client.zcard(this.index.expiry),
        ]);
        return {
          ...counters,
          cacheBytes: Number(total ?? 0),
          cacheEntries: entries,
        };
      }
    } catch (error) {
      this.warnRedis('stats', error);
    }
    return { ...counters, cacheBytes: null, cacheEntries: null };
  }

  private warnRedis(operation: string, error: unknown): void {
    this.logger.warn(
      `Redis ${operation} failed for the Last.fm cache: ${
        error instanceof Error ? error.message : String(error)
      }`,
    );
  }
}
