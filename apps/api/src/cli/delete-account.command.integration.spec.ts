import { randomUUID } from 'node:crypto';
import { Logger } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { JwtService } from '@nestjs/jwt';
import type { PrismaClient } from '@prisma/client';
import { AuthService } from '@/infrastructure/auth/auth.service';
import { RedisCacheService } from '@/infrastructure/cache/redis-cache.service';
import { RedisConnection } from '@/infrastructure/cache/redis-connection';
import {
  requireRedisForTests,
  testRedisUrl,
} from '@/infrastructure/cache/redis-test-server.testing';
import {
  insertUser,
  requirePostgresForTests,
  testDatabaseUrl,
  TestDatabases,
  type TestDatabase,
} from '@/infrastructure/persistence/postgres-database.testing';
import { PrismaUserRepository } from '@/infrastructure/persistence/prisma-user.repository';
import type { PrismaService } from '@/infrastructure/persistence/prisma.service';
import { TokenCipher } from '@/infrastructure/security/token-cipher';
import { runDeleteAccountCommand } from './delete-account.command';

const hasPostgres = requirePostgresForTests();
const hasRedis = requireRedisForTests();
const describeWithServices = hasPostgres && hasRedis ? describe : describe.skip;

const KEY = Buffer.alloc(32, 9);
const CACHE_TTL_MS = 60_000;

describeWithServices('delete-account against Postgres and Redis', () => {
  const databases = new TestDatabases(testDatabaseUrl!);
  let db: TestDatabase;
  let prisma: PrismaClient;
  let connection: RedisConnection;
  let cache: RedisCacheService;
  let logged: string[];

  beforeAll(async () => {
    databases.prepare();
    connection = new RedisConnection(
      new ConfigService({ REDIS_URL: testRedisUrl }),
    );
    await connection.onModuleInit();
    cache = new RedisCacheService(connection);
  }, 60_000);

  afterAll(async () => {
    await connection.onModuleDestroy();
    databases.dropAll();
  });

  beforeEach(() => {
    db = databases.fresh();
    prisma = db.client();
    logged = [];
    for (const level of ['log', 'warn', 'error'] as const) {
      jest
        .spyOn(Logger.prototype, level)
        .mockImplementation((message: unknown) => {
          logged.push(String(message));
        });
    }
  });

  afterEach(async () => {
    jest.restoreAllMocks();
    await prisma.$disconnect();
  });

  const run = (argv: string[]) =>
    runDeleteAccountCommand(argv, {
      DATABASE_URL: db.url,
      REDIS_URL: testRedisUrl,
      SPOTIFY_TOKEN_ENCRYPTION_KEY: KEY.toString('base64'),
    });

  async function account(label: string) {
    const id = `${label}-${randomUUID()}`;
    insertUser(db, id);
    const cacheKey = `melofuse:test:${id}`;
    await cache.setJson(cacheKey, label, CACHE_TTL_MS, { owner: id });
    return { id, spotifyId: `spotify-${id}`, cacheKey };
  }

  const rowsOf = (userId: string) =>
    db.rows<Record<string, number>>(
      `SELECT
        (SELECT count(*)::int FROM users WHERE "id" = '${userId}') AS users,
        (SELECT count(*)::int FROM playlists WHERE "userId" = '${userId}') AS playlists,
        (SELECT count(*)::int FROM seed_usages WHERE "userId" = '${userId}') AS "seedUsages",
        (SELECT count(*)::int FROM user_usage_stats WHERE "userId" = '${userId}') AS stats,
        (SELECT count(*)::int FROM account_deletions WHERE "userId" = '${userId}') AS markers`,
    )[0];

  const PRESENT = {
    users: 1,
    playlists: 1,
    seedUsages: 1,
    stats: 1,
    markers: 0,
  };
  const DELETED = {
    users: 0,
    playlists: 0,
    seedUsages: 0,
    stats: 0,
    markers: 1,
  };

  it('reports what a deletion would lose and writes nothing by default', async () => {
    const target = await account('target');
    const before = db.snapshot();

    await expect(run([`--spotify-id=${target.spotifyId}`])).resolves.toEqual({
      mode: 'dry-run',
      found: true,
      disconnected: false,
      creations: 1,
      deleted: false,
    });

    expect(db.snapshot()).toEqual(before);
    await expect(cache.exists(target.cacheKey)).resolves.toBe(true);
  });

  it('has the same effects as in-app deletion and leaves other accounts alone', async () => {
    const target = await account('target');
    const bystander = await account('bystander');
    const jwt = new JwtService({ secret: 'delete-account-test-secret' });
    const auth = new AuthService(
      null as never,
      new PrismaUserRepository(
        prisma as unknown as PrismaService,
        new TokenCipher(KEY),
      ),
      jwt,
      null as never,
      null as never,
    );
    const session = await jwt.signAsync({
      sub: target.id,
      spotifyId: target.spotifyId,
    });
    await expect(auth.getUserFromToken(session)).resolves.not.toBeNull();

    await expect(
      run([`--spotify-id=${target.spotifyId}`, '--confirm']),
    ).resolves.toEqual({
      mode: 'confirm',
      found: true,
      disconnected: false,
      creations: 1,
      deleted: true,
      cachePurged: true,
    });

    expect(rowsOf(target.id)).toEqual(DELETED);
    expect(rowsOf(bystander.id)).toEqual(PRESENT);
    await expect(cache.exists(target.cacheKey)).resolves.toBe(false);
    await expect(cache.exists(bystander.cacheKey)).resolves.toBe(true);
    await expect(auth.getUserFromToken(session)).resolves.toBeNull();
    expect(logged.join('\n')).not.toContain(target.id);
  });

  it('selects a disconnected account by its internal id and is harmless to repeat', async () => {
    const target = await account('target');
    db.sql(
      `UPDATE users SET "accessToken" = NULL, "refreshToken" = NULL, "displayName" = '', "imageUrl" = NULL WHERE "id" = '${target.id}'`,
    );
    const argv = [`--account-id=${target.id}`, '--confirm'];

    await expect(run(argv)).resolves.toMatchObject({
      disconnected: true,
      deleted: true,
    });
    await expect(run(argv)).resolves.toEqual({
      mode: 'confirm',
      found: false,
      deleted: false,
    });
    expect(rowsOf(target.id)).toEqual(DELETED);
  });

  it('deletes nothing when the identifier matches no account exactly', async () => {
    const target = await account('target');
    const before = db.snapshot();

    await expect(
      run([`--spotify-id=${target.spotifyId.slice(0, -1)}`, '--confirm']),
    ).resolves.toEqual({ mode: 'confirm', found: false, deleted: false });

    expect(db.snapshot()).toEqual(before);
  });

  it('refuses before touching the account when Redis is unreachable', async () => {
    const target = await account('target');

    jest.spyOn(RedisConnection.prototype, 'isReady').mockReturnValue(false);

    await expect(
      run([`--account-id=${target.id}`, '--confirm']),
    ).rejects.toThrow('Redis is unreachable; nothing was deleted');

    expect(rowsOf(target.id)).toEqual(PRESENT);
  });

  it('says so when the account was deleted but its cache was not purged', async () => {
    const target = await account('target');
    const ownerIndex = `melofuse:owner:${target.id}`;
    await connection.readyClient()!.set(ownerIndex, 'not-a-set', 'EX', 60);

    await expect(
      run([`--account-id=${target.id}`, '--confirm']),
    ).resolves.toMatchObject({ deleted: true, cachePurged: false });

    expect(rowsOf(target.id)).toEqual(DELETED);
    await connection.readyClient()!.del(ownerIndex);
  });
});
