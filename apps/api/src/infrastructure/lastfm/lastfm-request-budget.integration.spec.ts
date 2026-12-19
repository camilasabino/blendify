import { ConfigService } from '@nestjs/config';
import { randomUUID } from 'node:crypto';
import { RedisConnection } from '@/infrastructure/cache/redis-connection';
import {
  requireRedisForTests,
  testRedisUrl,
} from '@/infrastructure/cache/redis-test-server.testing';
import { RedisLastFmBudgetStore } from './lastfm-budget.redis-store';
import { LastFmRequestBudget } from './lastfm-request-budget';
import type { LastFmRequestLimits } from './lastfm-request-policy';

const describeWithRedis = requireRedisForTests() ? describe : describe.skip;

const LIMITS: LastFmRequestLimits = {
  windowMs: 60_000,
  windowLimit: 5,
  monthLimit: 100,
  burstMs: 200,
  burstLimit: 100,
};

describeWithRedis('LastFmRequestBudget against real Redis', () => {
  let connection: RedisConnection;
  let keyPrefix: string;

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
    keyPrefix = `melofuse:test:${randomUUID()}`;
  });

  afterEach(async () => {
    const client = connection.readyClient();
    const keys = (await client?.keys(`${keyPrefix}:*`)) ?? [];
    if (keys.length > 0) {
      await client?.del(...keys);
    }
  });

  function instance(limits: LastFmRequestLimits = LIMITS): LastFmRequestBudget {
    return new LastFmRequestBudget(connection, { keyPrefix, limits });
  }

  it('shares one window between instances under concurrency', async () => {
    const first = instance();
    const second = instance();

    const results = await Promise.all(
      Array.from({ length: 20 }, (_, index) =>
        (index % 2 ? first : second).acquire(),
      ),
    );

    expect(results.filter((result) => result.admitted)).toHaveLength(5);
    await expect(first.takeUsage()).resolves.toMatchObject({
      windowRequests: 5,
      monthRequests: 5,
    });
  });

  it('shares the month ceiling between instances', async () => {
    const limits = { ...LIMITS, monthLimit: 2 };
    await instance(limits).acquire();
    await instance(limits).acquire();

    await expect(instance(limits).acquire()).resolves.toMatchObject({
      admitted: false,
      reason: 'local_budget',
    });
  });

  it('returns an unused reservation exactly once', async () => {
    const client = connection.readyClient();
    if (!client) {
      throw new Error('Redis is not ready');
    }
    const store = new RedisLastFmBudgetStore(client, keyPrefix);
    const first = await store.admit('2026-01', LIMITS, 10_000);
    await store.admit('2026-01', LIMITS, 10_000);
    if (first.outcome !== 'admitted') {
      throw new Error('expected an admission');
    }

    await store.release('2026-01', first.reservationId);
    await store.release('2026-01', first.reservationId);

    await expect(store.usage('2026-01', LIMITS.windowMs)).resolves.toEqual({
      windowRequests: 1,
      monthRequests: 1,
    });
  });

  it('spaces a burst across instances', async () => {
    const limits = { ...LIMITS, burstLimit: 2 };
    const startedAt = Date.now();

    for (const budget of [instance(limits), instance(limits)]) {
      await budget.acquire();
      await budget.acquire();
    }

    expect(Date.now() - startedAt).toBeGreaterThanOrEqual(limits.burstMs - 20);
  });

  it('queues concurrent requests across instances without refusing any', async () => {
    const limits = {
      ...LIMITS,
      windowLimit: 100,
      burstMs: 200,
      burstLimit: 2,
    };
    const startedAt = Date.now();

    const results = await Promise.all(
      Array.from({ length: 12 }, () => instance(limits).acquire()),
    );

    expect(results.every((result) => result.admitted)).toBe(true);
    expect(Date.now() - startedAt).toBeGreaterThanOrEqual(1000 - 20);
  });

  it('does not send a reserved request after another instance opens a cooldown', async () => {
    const limits = { ...LIMITS, burstMs: 200, burstLimit: 1 };
    const first = instance(limits);
    await first.acquire();
    const waiting = first.acquire();

    await instance(limits).rateLimited(null);

    await expect(waiting).resolves.toMatchObject({
      admitted: false,
      category: 'rate_limited',
      reason: 'local_cooldown',
    });
  });

  it('shares a provider cooldown, escalating only across cooldowns', async () => {
    const first = instance();
    await expect(first.rateLimited(null)).resolves.toBe(60);
    await expect(instance().rateLimited(null)).resolves.toBe(60);

    await expect(instance().acquire()).resolves.toMatchObject({
      admitted: false,
      category: 'rate_limited',
      reason: 'local_cooldown',
    });
    await expect(instance().rateLimited(120_000)).resolves.toBe(120);
  });

  it('shares the transient failure threshold and the access rejection', async () => {
    for (let index = 0; index < 5; index += 1) {
      await instance().transientFailure();
    }
    await expect(instance().acquire()).resolves.toMatchObject({
      admitted: false,
      category: 'provider_server',
    });

    await expect(
      instance().accessRefused('credentials_rejected'),
    ).resolves.toBe(true);
    await expect(
      instance().accessRefused('credentials_rejected'),
    ).resolves.toBe(false);
    await expect(instance().acquire()).resolves.toMatchObject({
      admitted: false,
      category: 'credentials_rejected',
    });
  });
});
