import { ConfigService } from '@nestjs/config';
import { randomUUID } from 'node:crypto';
import { RedisConnection } from '@/infrastructure/cache/redis-connection';
import { RedisRequestLimitStore } from './redis-request-limit.store';
import {
  requireRedisForTests,
  testRedisUrl as redisUrl,
} from '@/infrastructure/cache/redis-test-server.testing';

const describeWithRedis = requireRedisForTests() ? describe : describe.skip;

const HELD_LEASE_MS = 30_000;
const SHORT_LEASE_MS = 300;
const RENEWED_LEASE_MS = 1_000;
const RENEWAL_INTERVAL_MS = 200;

function sleep(ms: number): Promise<void> {
  return new Promise((resolve) => setTimeout(resolve, ms));
}

describeWithRedis('RedisRequestLimitStore against real Redis', () => {
  let connection: RedisConnection;
  let store: RedisRequestLimitStore;
  let prefix: string;

  beforeAll(async () => {
    connection = new RedisConnection({
      get: () => redisUrl,
    } as unknown as ConfigService);
    await connection.onModuleInit();
    store = new RedisRequestLimitStore(connection);
  });

  afterAll(async () => {
    await connection.onModuleDestroy();
  });

  beforeEach(() => {
    prefix = `melofuse:test:${randomUUID()}`;
  });

  function permit(
    id: string,
    client = 'a',
    clientLimit = 2,
    globalLimit = 3,
    leaseMs = HELD_LEASE_MS,
  ) {
    return {
      permitId: id,
      clientKey: `${prefix}:{gen}:client:${client}`,
      globalKey: `${prefix}:{gen}:global`,
      clientLimit,
      globalLimit,
      leaseMs,
    };
  }

  it('counts a fixed window with a TTL set on the first hit', async () => {
    const key = `${prefix}:rl`;
    const first = await store.hit(key, 1_000);
    const second = await store.hit(key, 1_000);

    expect(first.count).toBe(1);
    expect(first.resetInMs).toBeGreaterThan(900);
    expect(first.resetInMs).toBeLessThanOrEqual(1_000);
    expect(second.count).toBe(2);
    expect(second.resetInMs).toBeLessThanOrEqual(first.resetInMs);

    await sleep(1_050);
    await expect(store.hit(key, 1_000)).resolves.toMatchObject({ count: 1 });
  });

  it('does not extend the window on later hits', async () => {
    const key = `${prefix}:rl`;
    await store.hit(key, 1_000);
    await sleep(600);

    const later = await store.hit(key, 1_000);

    expect(later.count).toBe(2);
    expect(later.resetInMs).toBeLessThanOrEqual(400);
  });

  it('counts concurrent hits exactly once each', async () => {
    const key = `${prefix}:rl`;
    const hits = await Promise.all(
      Array.from({ length: 50 }, () => store.hit(key, 5_000)),
    );
    const counts = hits.map((hit) => hit.count).sort((a, b) => a - b);
    expect(counts).toEqual(Array.from({ length: 50 }, (_, i) => i + 1));
  });

  it('enforces per-client and global caps atomically', async () => {
    const results = await Promise.all(
      Array.from({ length: 30 }, (_, i) =>
        store.acquire(permit(`p${i}`, `client-${i % 5}`)),
      ),
    );
    expect(results.filter((result) => result.acquired)).toHaveLength(3);

    const clientResults = await Promise.all(
      Array.from({ length: 10 }, (_, i) =>
        store.acquire(permit(`q${i}`, 'solo', 2, 100)),
      ),
    );
    expect(clientResults.filter((result) => result.acquired)).toHaveLength(2);
    expect(clientResults.find((result) => !result.acquired)).toEqual({
      acquired: false,
      scope: 'client',
    });
  });

  it('frees capacity on release', async () => {
    await store.acquire(permit('p1'));
    await store.acquire(permit('p2'));
    await expect(store.acquire(permit('p3'))).resolves.toMatchObject({
      acquired: false,
      scope: 'client',
    });
    await store.release(permit('p1'));
    await expect(store.acquire(permit('p3'))).resolves.toEqual({
      acquired: true,
    });
  });

  it('recovers abandoned permits after the lease expires', async () => {
    const abandoned = (id: string) => permit(id, 'a', 2, 3, SHORT_LEASE_MS);
    await expect(store.acquire(abandoned('p1'))).resolves.toEqual({
      acquired: true,
    });
    await expect(store.acquire(abandoned('p2'))).resolves.toEqual({
      acquired: true,
    });
    await sleep(SHORT_LEASE_MS + 50);
    await expect(store.acquire(permit('p3'))).resolves.toEqual({
      acquired: true,
    });
    await expect(store.renew(abandoned('p1'), SHORT_LEASE_MS)).resolves.toBe(
      false,
    );
  });

  it('keeps a renewed permit alive past its original lease', async () => {
    const leased = (id: string) => permit(id, 'a', 2, 3, RENEWED_LEASE_MS);
    await store.acquire(leased('p1'));
    await store.acquire(leased('p2'));
    const startedAt = Date.now();
    while (Date.now() - startedAt < RENEWED_LEASE_MS + 200) {
      await sleep(RENEWAL_INTERVAL_MS);
      await expect(store.renew(leased('p1'), RENEWED_LEASE_MS)).resolves.toBe(
        true,
      );
    }
    await expect(store.acquire(permit('p3'))).resolves.toEqual({
      acquired: true,
    });
    await expect(store.acquire(permit('p4'))).resolves.toEqual({
      acquired: false,
      scope: 'client',
    });
  });
});
