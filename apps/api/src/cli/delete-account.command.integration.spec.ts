import { randomUUID } from 'node:crypto';
import { Logger } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { JwtService } from '@nestjs/jwt';
import type { PrismaClient } from '@prisma/client';
import { AI_SESSION_RECORD_VERSION } from '@/domain/ai/ai-session';
import {
  createSpotifyPreview,
  destinationRecordFor,
} from '@/domain/preview/spotify-preview';
import { Playlist } from '@/domain/playlist/playlist.entity';
import { RedisAiSessionRepository } from '@/infrastructure/ai/redis-ai-session.repository';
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
import { PrismaAccountDeletionLedgerRepository } from '@/infrastructure/persistence/prisma-account-deletion-ledger.repository';
import { PrismaPlaylistRepository } from '@/infrastructure/persistence/prisma-playlist.repository';
import { PrismaSpotifyCredentialRepository } from '@/infrastructure/persistence/prisma-spotify-credential.repository';
import { PrismaUsageStatsRepository } from '@/infrastructure/persistence/prisma-usage-stats.repository';
import { PrismaUserRepository } from '@/infrastructure/persistence/prisma-user.repository';
import type { PrismaService } from '@/infrastructure/persistence/prisma.service';
import { RedisSpotifyPreviewRepository } from '@/infrastructure/preview/redis-spotify-preview.repository';
import { TokenCipher } from '@/infrastructure/security/token-cipher';
import { runDeleteAccountCommand } from './delete-account.command';

const hasPostgres = requirePostgresForTests();
const hasRedis = requireRedisForTests();
const describeWithServices = hasPostgres && hasRedis ? describe : describe.skip;

const KEY = Buffer.alloc(32, 9);
const CACHE_TTL_MS = 60_000;
const LATE_GENERATION = {
  kind: 'artist_mix',
  version: 2,
  exclusions: { artists: [], tracks: [] },
  targetDurationMinutes: null,
  popularity: 'balanced',
  orderMode: 'random',
  filters: {
    region: null,
    femaleVocals: false,
    releaseRange: null,
    excludeLive: false,
  },
  tracksPerSeed: 5,
  seeds: [{ id: 'artist-1', name: 'Synthetic Artist' }],
} as never;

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

  const users = () =>
    new PrismaUserRepository(
      prisma as unknown as PrismaService,
      new TokenCipher(KEY),
    );

  const confirmAfterDryRun = async (selector: string) => {
    const preview = await run([selector]);
    return [selector, '--confirm', `--authorization=${preview.authorization}`];
  };

  const reauthorize = (target: { spotifyId: string }) =>
    users().upsertWithTokens({
      id: randomUUID(),
      spotifyId: target.spotifyId,
      displayName: 'Synthetic Listener',
      accessToken: 'new-access',
      refreshToken: 'new-refresh',
      tokenExpiresAt: new Date(Date.now() + CACHE_TTL_MS),
      authorizedAt: new Date(Date.now() + 1_000),
      authorizedClientId: 'client-1',
    });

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
      accountId: target.id,
      authorization: expect.stringMatching(/^authorized:.+Z$/) as string,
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
      users(),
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
      run(await confirmAfterDryRun(`--spotify-id=${target.spotifyId}`)),
    ).resolves.toEqual({
      mode: 'confirm',
      accountId: target.id,
      authorization: expect.stringMatching(/^authorized:.+Z$/) as string,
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
    const argv = await confirmAfterDryRun(`--account-id=${target.id}`);

    await expect(run(argv)).resolves.toMatchObject({
      disconnected: true,
      deleted: true,
    });
    await expect(run(argv)).resolves.toEqual({
      mode: 'confirm',
      found: false,
      deleted: false,
      cachePurged: true,
    });
    expect(rowsOf(target.id)).toEqual(DELETED);
  });

  it('deletes nothing when the identifier matches no account exactly', async () => {
    const target = await account('target');
    const before = db.snapshot();

    await expect(
      run([
        `--spotify-id=${target.spotifyId.slice(0, -1)}`,
        '--confirm',
        '--authorization=none',
      ]),
    ).resolves.toEqual({ mode: 'confirm', found: false, deleted: false });

    expect(db.snapshot()).toEqual(before);
  });

  it('refuses before touching the account when Redis is unreachable', async () => {
    const target = await account('target');

    const argv = await confirmAfterDryRun(`--account-id=${target.id}`);
    jest.spyOn(RedisConnection.prototype, 'isReady').mockReturnValue(false);

    await expect(run(argv)).rejects.toThrow(
      'Redis is unreachable; nothing was deleted',
    );

    expect(rowsOf(target.id)).toEqual(PRESENT);
  });

  it('says so when the account was deleted but its cache was not purged', async () => {
    const target = await account('target');
    const ownerIndex = `melofuse:owner:${target.id}`;
    await connection.readyClient()!.set(ownerIndex, 'not-a-set', 'EX', 60);

    await expect(
      run(await confirmAfterDryRun(`--account-id=${target.id}`)),
    ).resolves.toMatchObject({ deleted: true, cachePurged: false });

    expect(rowsOf(target.id)).toEqual(DELETED);
    await connection.readyClient()!.del(ownerIndex);
  });

  it('completes a failed purge when the same command is repeated', async () => {
    const target = await account('target');
    const argv = await confirmAfterDryRun(`--account-id=${target.id}`);
    jest
      .spyOn(RedisCacheService.prototype, 'purgeOwner')
      .mockRejectedValueOnce(new Error('connection reset'));

    await expect(run(argv)).resolves.toMatchObject({
      deleted: true,
      cachePurged: false,
    });
    await expect(cache.exists(target.cacheKey)).resolves.toBe(true);

    await expect(run(argv)).resolves.toEqual({
      mode: 'confirm',
      found: false,
      deleted: false,
      cachePurged: true,
    });
    await expect(cache.exists(target.cacheKey)).resolves.toBe(false);
  });

  it('refuses when the person authorized again after the dry run', async () => {
    const target = await account('target');
    const argv = await confirmAfterDryRun(`--account-id=${target.id}`);
    await reauthorize(target);

    await expect(run(argv)).rejects.toThrow('nothing was deleted');

    expect(rowsOf(target.id)).toEqual(PRESENT);
    await expect(cache.exists(target.cacheKey)).resolves.toBe(true);
  });

  it('refuses when a rejected account was reconnected after the dry run', async () => {
    const target = await account('target');
    db.sql(
      `UPDATE users SET "accessToken" = NULL, "refreshToken" = NULL, "authorizedAt" = NULL, "credentialsRejectedAt" = now() WHERE "id" = '${target.id}'`,
    );
    const argv = await confirmAfterDryRun(`--account-id=${target.id}`);
    expect(argv[2]).toMatch(/^--authorization=rejected:/);
    await reauthorize(target);

    await expect(run(argv)).rejects.toThrow('nothing was deleted');

    expect(rowsOf(target.id)).toEqual(PRESENT);
  });

  it('refuses when a new authorization commits while the deletion waits on it', async () => {
    const target = await account('target');
    const argv = await confirmAfterDryRun(`--account-id=${target.id}`);
    const blockedDeletes = () =>
      db.rows<{ waiting: number }>(
        `SELECT count(*)::int AS waiting FROM pg_stat_activity
         WHERE datname = current_database() AND wait_event_type = 'Lock' AND query LIKE 'DELETE%'`,
      )[0].waiting;
    let deletion: Promise<unknown> = Promise.resolve();

    await prisma.$transaction(
      async (tx) => {
        await tx.user.update({
          where: { id: target.id },
          data: { authorizedAt: new Date(Date.now() + 1_000) },
        });
        deletion = expect(run(argv)).rejects.toThrow('nothing was deleted');
        while (blockedDeletes() === 0) {
          await new Promise((resolve) => setTimeout(resolve, 25));
        }
      },
      { timeout: 20_000 },
    );
    await deletion;

    expect(rowsOf(target.id)).toEqual(PRESENT);
  }, 30_000);

  it.each([
    ['with the purge mark in place', false],
    ['after Redis restarts and loses the purge mark', true],
  ])('lets no late write bring anything back %s', async (_, restarted) => {
    const target = await account('target');
    const service = prisma as unknown as PrismaService;
    const apiCache = new RedisCacheService(
      connection,
      'fail-closed',
      new PrismaAccountDeletionLedgerRepository(service),
    );
    const previews = new RedisSpotifyPreviewRepository(apiCache);
    const sessions = new RedisAiSessionRepository(apiCache);
    const preview = createSpotifyPreview(
      { ownerUserId: target.id, playlist: {} as never },
      new Date(),
    );
    const token = randomUUID();
    const playlist = Playlist.create({
      id: randomUUID(),
      userId: target.id,
      name: 'Late mix',
      seeds: [{ type: 'artist', id: 'artist-1', name: 'Synthetic Artist' }],
      tracks: [],
      generation: LATE_GENERATION,
    });

    await run(await confirmAfterDryRun(`--account-id=${target.id}`));
    if (restarted) {
      await connection.readyClient()!.del(`melofuse:owner-purged:${target.id}`);
    }

    await expect(
      new PrismaPlaylistRepository(service).save(playlist),
    ).rejects.toThrow();
    await expect(
      new PrismaUsageStatsRepository(service).recordMix({
        userId: target.id,
        kind: 'artist',
        seeds: [
          { kind: 'artist', seedKey: 'artist-1', name: 'Synthetic Artist' },
        ],
      }),
    ).rejects.toThrow();
    await expect(
      new PrismaSpotifyCredentialRepository(
        service,
        new TokenCipher(KEY),
      ).rotate(
        target.id,
        `v1.k.refresh-${target.id}`,
        {
          accessToken: 'late-access',
          refreshToken: 'late-refresh',
          tokenExpiresAt: new Date(),
        },
        new Date(),
      ),
    ).resolves.toBe(false);
    await previews.create(preview, CACHE_TTL_MS);
    await expect(
      previews.createDestinationIfAbsent(
        destinationRecordFor(preview, {} as never, new Date()),
        CACHE_TTL_MS,
      ),
    ).resolves.toBe(false);
    await sessions.save(
      token,
      { version: AI_SESSION_RECORD_VERSION, ownerUserId: target.id } as never,
      CACHE_TTL_MS,
    );

    expect(rowsOf(target.id)).toEqual(DELETED);
    await expect(previews.find(preview.id)).resolves.toBeNull();
    await expect(previews.findDestination(preview.id)).resolves.toBeNull();
    await expect(sessions.find(token)).resolves.toBeNull();
    await expect(
      connection.readyClient()!.exists(`melofuse:owner:${target.id}`),
    ).resolves.toBe(0);
  });
});
