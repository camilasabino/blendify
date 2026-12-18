import { ConfigService } from '@nestjs/config';
import { randomUUID } from 'node:crypto';
import { RedisConnection } from '@/infrastructure/cache/redis-connection';
import {
  requireRedisForTests,
  testRedisUrl,
} from '@/infrastructure/cache/redis-test-server.testing';
import { LastFmCache, lastFmEntrySize } from './lastfm-cache';
import { lastFmCacheIndex } from './lastfm-cache-keys';

const describeWithRedis = requireRedisForTests() ? describe : describe.skip;

const VALUE = 'x'.repeat(500);

describeWithRedis('LastFmCache against real Redis', () => {
  let connection: RedisConnection;
  let root: string;

  beforeAll(async () => {
    connection = new RedisConnection({
      get: () => testRedisUrl,
    } as unknown as ConfigService);
    await connection.onModuleInit();
  });

  afterAll(async () => {
    await connection.onModuleDestroy();
  });

  beforeEach(() => {
    root = `melofuse:test:${randomUUID()}`;
  });

  afterEach(async () => {
    const client = connection.readyClient();
    const keys = (await client?.keys(`${root}:*`)) ?? [];
    if (keys.length > 0) {
      await client?.del(...keys);
    }
  });

  const key = (name: string | number) => `${root}:lastfm:${name}`;
  const size = (name: string | number) =>
    lastFmEntrySize(key(name), JSON.stringify(VALUE));

  function instance(budgetBytes: number): LastFmCache {
    return new LastFmCache(connection, {
      budgetBytes,
      indexPrefix: `${root}:index`,
    });
  }

  async function storedBytes(): Promise<number> {
    const client = connection.readyClient();
    const keys = (await client?.keys(`${root}:lastfm:*`)) ?? [];
    const sizes = await Promise.all(
      keys.map(async (name) =>
        lastFmEntrySize(name, (await client?.get(name)) ?? ''),
      ),
    );
    return sizes.reduce((total, bytes) => total + bytes, 0);
  }

  it('never exceeds the budget with concurrent writers on two instances', async () => {
    const budget = size(10) * 5;
    const first = instance(budget);
    const second = instance(budget);

    await Promise.all(
      Array.from({ length: 40 }, (_, index) =>
        (index % 2 ? first : second).setJson(
          key(index + 10),
          VALUE,
          60_000 + index,
        ),
      ),
    );

    const stats = await first.takeStats();
    expect(stats.cacheEntries).toBe(5);
    expect(stats.cacheBytes).toBeLessThanOrEqual(budget);
    await expect(storedBytes()).resolves.toBe(stats.cacheBytes);
  });

  it('evicts the soonest-expiring entry first', async () => {
    const store = instance(size('a') * 2);
    await store.setJson(key('a'), VALUE, 90_000);
    await store.setJson(key('b'), VALUE, 30_000);

    await store.setJson(key('c'), VALUE, 60_000);

    await expect(store.getJson(key('b'))).resolves.toBeNull();
    await expect(store.getJson(key('a'))).resolves.toBe(VALUE);
    await expect(store.takeStats()).resolves.toMatchObject({
      cacheEvictions: 1,
    });
  });

  it('counts a rewritten entry once and never stores an oversized one', async () => {
    const store = instance(size('a'));
    await store.setJson(key('a'), VALUE, 60_000);
    await store.setJson(key('a'), VALUE, 60_000);

    await store.setJson(key('b'), VALUE.repeat(5), 60_000);

    await expect(store.getJson(key('b'))).resolves.toBeNull();
    await expect(store.takeStats()).resolves.toEqual({
      cacheBytes: size('a'),
      cacheEntries: 1,
      cacheEvictions: 0,
      cacheOversizedWrites: 1,
    });
  });

  it('drops expired entries from the accounting and keeps their TTL', async () => {
    const store = instance(size('a') * 10);
    await store.setJson(key('a'), VALUE, 50);
    await new Promise((resolve) => setTimeout(resolve, 100));

    await store.setJson(key('b'), VALUE, 60_000);

    await expect(store.takeStats()).resolves.toMatchObject({
      cacheBytes: size('b'),
      cacheEntries: 1,
    });
    const client = connection.readyClient();
    const index = lastFmCacheIndex(`${root}:index`);
    for (const name of [key('b'), index.expiry, index.total]) {
      const ttl = await client?.pttl(name);
      expect(ttl).toBeGreaterThan(50_000);
      expect(ttl).toBeLessThanOrEqual(60_000);
    }
  });
});
