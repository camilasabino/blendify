import type { LastFmCache } from './lastfm-cache';

/** Stands in for the Redis cache where a test only needs hits and misses. */
export function memoryLastFmCache(): LastFmCache {
  const entries = new Map<string, string>();
  return {
    getJson: (key: string) => {
      const raw = entries.get(key);
      return Promise.resolve(
        raw === undefined ? null : (JSON.parse(raw) as unknown),
      );
    },
    setJson: (key: string, value: unknown) => {
      entries.set(key, JSON.stringify(value));
      return Promise.resolve();
    },
  } as unknown as LastFmCache;
}
