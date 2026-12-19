import { ConfigService } from '@nestjs/config';
import { randomUUID } from 'node:crypto';
import { CoordinationUnavailableError } from '@/domain/errors/coordination-unavailable.error';
import { RedisCacheService } from './redis-cache.service';
import { RedisConnection } from './redis-connection';
import {
  requireRedisForTests,
  testRedisUrl as redisUrl,
} from './redis-test-server.testing';

const describeWithRedis = requireRedisForTests() ? describe : describe.skip;

describeWithRedis('RedisCacheService owned keys against real Redis', () => {
  let connection: RedisConnection;
  let cache: RedisCacheService;

  beforeAll(async () => {
    connection = new RedisConnection({
      get: () => redisUrl,
    } as unknown as ConfigService);
    await connection.onModuleInit();
    cache = new RedisCacheService(connection);
  });

  afterAll(async () => {
    await connection.onModuleDestroy();
  });

  it('deletes a key only for the owner that set it', async () => {
    const key = `melofuse:test:${randomUUID()}`;

    await expect(cache.setIfAbsent(key, 'owner-a', 5_000)).resolves.toBe(true);
    await expect(cache.setIfAbsent(key, 'owner-b', 5_000)).resolves.toBe(false);

    await cache.deleteIfValue(key, 'owner-b');
    await expect(cache.exists(key)).resolves.toBe(true);

    await cache.deleteIfValue(key, 'owner-a');
    await expect(cache.exists(key)).resolves.toBe(false);
  });

  it('purges every key registered for an owner and nothing else', async () => {
    const owner = randomUUID();
    const other = randomUUID();
    const prefix = `melofuse:test:${randomUUID()}`;
    await cache.setJson(`${prefix}:a`, 1, 60_000, { owner });
    await cache.setIfAbsent(`${prefix}:lock`, 'x', 60_000, { owner });
    await cache.setJson(`${prefix}:other`, 2, 60_000, { owner: other });
    await cache.setJson(`${prefix}:shared`, 3, 60_000);

    await cache.purgeOwner(owner);

    await expect(cache.exists(`${prefix}:a`)).resolves.toBe(false);
    await expect(cache.exists(`${prefix}:lock`)).resolves.toBe(false);
    await expect(cache.exists(`${prefix}:other`)).resolves.toBe(true);
    await expect(cache.exists(`${prefix}:shared`)).resolves.toBe(true);
    await cache.purgeOwner(other);
    await cache.deleteIfValue(`${prefix}:shared`, '3');
  });

  it('purges owners with more keys than one deletion chunk', async () => {
    const owner = randomUUID();
    const prefix = `melofuse:test:${randomUUID()}`;
    const keys = Array.from(
      { length: 1_200 },
      (_, index) => `${prefix}:${index}`,
    );
    await Promise.all(
      keys.map((key) => cache.setJson(key, 1, 60_000, { owner })),
    );

    await cache.purgeOwner(owner);

    const remaining = await Promise.all(keys.map((key) => cache.exists(key)));
    expect(remaining.some(Boolean)).toBe(false);
  });

  it('refuses owned writes from another process once the owner is purged', async () => {
    const owner = randomUUID();
    const other = randomUUID();
    const prefix = `melofuse:test:${randomUUID()}`;
    const apiConnection = new RedisConnection({
      get: () => redisUrl,
    } as unknown as ConfigService);
    await apiConnection.onModuleInit();
    const api = new RedisCacheService(apiConnection);
    const write = (index: number) =>
      api.setJson(`${prefix}:${index}`, index, 60_000, { owner });

    await Promise.all([write(1), cache.purgeOwner(owner), write(2)]);
    await write(3);
    await expect(
      api.setIfAbsent(`${prefix}:lock`, 'x', 60_000, { owner }),
    ).resolves.toBe(false);
    await api.setJson(`${prefix}:other`, 4, 60_000, { owner: other });

    for (const suffix of ['1', '2', '3', 'lock']) {
      await expect(cache.exists(`${prefix}:${suffix}`)).resolves.toBe(false);
    }
    await expect(cache.getJson(`${prefix}:other`)).resolves.toBe(4);
    await cache.purgeOwner(other);
    await apiConnection.onModuleDestroy();
  });

  it('lets a new owner acquire after the lease expires, safe from the old owner', async () => {
    const key = `melofuse:test:${randomUUID()}`;

    await cache.setIfAbsent(key, 'owner-a', 50);
    await new Promise((resolve) => setTimeout(resolve, 100));
    await expect(cache.setIfAbsent(key, 'owner-b', 5_000)).resolves.toBe(true);

    await cache.deleteIfValue(key, 'owner-a');
    await expect(cache.exists(key)).resolves.toBe(true);
    await cache.deleteIfValue(key, 'owner-b');
  });

  it('renews a key only for its owner', async () => {
    const key = `melofuse:test:${randomUUID()}`;
    const client = connection.readyClient()!;

    await cache.setIfAbsent(key, 'owner-a', 10_000);
    await expect(cache.renewIfValue(key, 'owner-b', 60_000)).resolves.toBe(
      false,
    );
    expect(await client.pttl(key)).toBeLessThanOrEqual(10_000);

    await expect(cache.renewIfValue(key, 'owner-a', 60_000)).resolves.toBe(
      true,
    );
    expect(await client.pttl(key)).toBeGreaterThan(10_000);

    await cache.deleteIfValue(key, 'owner-a');
    await expect(cache.renewIfValue(key, 'owner-a', 60_000)).resolves.toBe(
      false,
    );
  });

  it('replaces a JSON document only while nested fields match', async () => {
    const key = `melofuse:test:${randomUUID()}`;
    const expected = {
      'execution.status': 'generating',
      'execution.attemptId': 'attempt-a',
    };

    await cache.setJson(
      key,
      { execution: { status: 'generating', attemptId: 'attempt-b' } },
      5_000,
    );
    await expect(
      cache.setJsonIfFields(key, { execution: null }, 5_000, expected),
    ).resolves.toBe(false);

    await cache.setJson(
      key,
      { execution: { status: 'generating', attemptId: 'attempt-a' } },
      5_000,
    );
    await expect(
      cache.setJsonIfFields(
        key,
        { execution: { status: 'generated' } },
        5_000,
        expected,
      ),
    ).resolves.toBe(true);
    await expect(cache.getJson(key)).resolves.toEqual({
      execution: { status: 'generated' },
    });
    await expect(
      cache.setJsonIfFields(key, { execution: null }, 5_000, expected),
    ).resolves.toBe(false);
    await expect(
      cache.setJsonIfFields(`${key}:missing`, {}, 5_000, expected),
    ).resolves.toBe(false);
  });

  it('deletes a JSON document only while nested fields match', async () => {
    const key = `melofuse:test:${randomUUID()}`;
    const expected = {
      'destination.status': 'publishing',
      'destination.attemptId': 'attempt-a',
    };

    await cache.setJson(
      key,
      { destination: { status: 'publishing', attemptId: 'attempt-b' } },
      5_000,
    );
    await expect(cache.deleteIfFields(key, expected)).resolves.toBe(false);
    await expect(cache.getJson(key)).resolves.not.toBeNull();

    await cache.setJson(
      key,
      { destination: { status: 'publishing', attemptId: 'attempt-a' } },
      5_000,
    );
    await expect(cache.deleteIfFields(key, expected)).resolves.toBe(true);
    await expect(cache.getJson(key)).resolves.toBeNull();
    await expect(cache.deleteIfFields(key, expected)).resolves.toBe(false);

    await connection.readyClient()?.set(key, 'not-json', 'PX', 5_000);
    await expect(cache.deleteIfFields(key, expected)).resolves.toBe(false);
  });

  it('lets exactly one of many concurrent coordinated claims win', async () => {
    const strict = new RedisCacheService(connection, 'fail-closed');
    const key = `melofuse:test:${randomUUID()}`;

    const results = await Promise.all(
      Array.from({ length: 20 }, (_, index) =>
        strict.setIfAbsent(key, `owner-${index}`, 5_000, {
          coordination: true,
        }),
      ),
    );

    expect(results.filter(Boolean)).toHaveLength(1);
  });
});

describeWithRedis(
  'RedisCacheService coordination after Redis disconnects',
  () => {
    it('fails closed instead of granting a claim from process memory', async () => {
      const connection = new RedisConnection({
        get: () => redisUrl,
      } as unknown as ConfigService);
      await connection.onModuleInit();
      const strict = new RedisCacheService(connection, 'fail-closed');
      const key = `melofuse:test:${randomUUID()}`;
      await expect(
        strict.setIfAbsent(key, 'owner-a', 5_000, { coordination: true }),
      ).resolves.toBe(true);

      await connection.onModuleDestroy();

      await expect(
        strict.setIfAbsent(key, 'owner-b', 5_000, { coordination: true }),
      ).rejects.toBeInstanceOf(CoordinationUnavailableError);
      await expect(
        strict.setJsonIfFields(
          key,
          {},
          5_000,
          { status: 'publishing' },
          { coordination: true },
        ),
      ).rejects.toBeInstanceOf(CoordinationUnavailableError);
    });
  },
);
