import Redis from 'ioredis';
import { randomUUID } from 'node:crypto';
import {
  requireRedisForTests,
  testRedisUrl,
} from '@/infrastructure/cache/redis-test-server.testing';
import { LastFmCache } from './lastfm-cache';
import {
  lastFmPurgeTargets,
  purgeLastFmData,
  type LastFmPurgeScope,
  type LastFmPurgeTarget,
} from './lastfm-purge';
import { lastFmCacheIndex } from './lastfm-cache-keys';

const describeWithRedis = requireRedisForTests() ? describe : describe.skip;

describeWithRedis('purgeLastFmData against real Redis', () => {
  let client: Redis;
  let root: string;

  beforeAll(() => {
    client = new Redis(testRedisUrl ?? '');
  });

  afterAll(async () => {
    await client.quit();
  });

  beforeEach(() => {
    root = `melofuse:test:${randomUUID()}`;
  });

  afterEach(async () => {
    const keys = await client.keys(`${root}:*`);
    if (keys.length > 0) {
      await client.del(...keys);
    }
  });

  const LASTFM = [
    'lastfm:similar-v3:cher|40',
    'lastfm:similar-tracks-v4:cher|believe|50',
    'lastfm:tag-artists:rock|50',
    'lastfm:tag-tracks:rock|100|p1',
    'lastfm:artist-tracks:name:cher|50',
    'lastfm:artist-tags:name:cher',
  ];
  const DERIVED = ['preview:spotify:v1:abc', 'ai:session:def'];
  const KEPT = [
    'preview:spotify:v1:abc:destination',
    'preview:spotify:v1:abc:claim',
    'lastfm-usage:window',
    'catalog:artist:1',
    'rl:search:client',
    'owner:user-1',
  ];

  function targets(scope: LastFmPurgeScope): LastFmPurgeTarget[] {
    return lastFmPurgeTargets(scope).map((target) => ({
      ...target,
      match: target.match.replace('melofuse', root),
      ...(target.index
        ? { index: lastFmCacheIndex(`${root}:lastfm-cache-index`) }
        : {}),
    }));
  }

  async function seed(): Promise<void> {
    await Promise.all(
      [...LASTFM, ...DERIVED, ...KEPT].map((key) =>
        client.set(`${root}:${key}`, '"value"', 'EX', 60),
      ),
    );
  }

  async function remaining(): Promise<string[]> {
    const keys = await client.keys(`${root}:*`);
    return keys.map((key) => key.slice(root.length + 1)).sort();
  }

  it('counts without deleting on a dry run', async () => {
    await seed();

    const counts = await purgeLastFmData(client, targets('termination'), {
      dryRun: true,
    });

    expect(counts.map(({ keys }) => keys)).toEqual([6, 0, 1, 1]);
    expect(counts.map(({ bytes }) => bytes > 0)).toEqual([
      true,
      false,
      true,
      true,
    ]);
    await expect(remaining()).resolves.toHaveLength(
      LASTFM.length + DERIVED.length + KEPT.length,
    );
  });

  it('removes Last.fm and derived data only, and is idempotent', async () => {
    await seed();

    await purgeLastFmData(client, targets('termination'), { dryRun: false });

    await expect(remaining()).resolves.toEqual([...KEPT].sort());
    await expect(
      purgeLastFmData(client, targets('termination'), { dryRun: false }),
    ).resolves.toEqual(
      expect.arrayContaining([
        { namespace: 'lastfm-cache', keys: 0, bytes: 0, remaining: 0 },
      ]),
    );
  });

  it('removes only the former image namespaces', async () => {
    await seed();

    await purgeLastFmData(client, targets('images'), { dryRun: false });

    await expect(remaining()).resolves.toEqual(
      [...LASTFM.slice(3), ...DERIVED, ...KEPT].sort(),
    );
  });

  it('releases the size accounting of the entries it removes', async () => {
    const cache = new LastFmCache(
      { readyClient: () => client },
      { indexPrefix: `${root}:lastfm-cache-index` },
    );
    await cache.setJson(`${root}:lastfm:similar-v3:cher|40`, [], 60_000);
    await cache.setJson(`${root}:lastfm:tag-tracks:rock|100|p1`, [], 60_000);
    const before = await cache.takeStats();

    await purgeLastFmData(client, targets('images'), { dryRun: false });

    const after = await cache.takeStats();
    expect(after.cacheEntries).toBe(1);
    expect(after.cacheBytes).toBeGreaterThan(0);
    expect(after.cacheBytes).toBeLessThan(before.cacheBytes ?? 0);

    await purgeLastFmData(client, targets('termination'), { dryRun: false });
    await expect(remaining()).resolves.toEqual([]);
  });
});
