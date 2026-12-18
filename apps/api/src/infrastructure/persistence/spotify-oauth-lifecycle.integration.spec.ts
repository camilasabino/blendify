import { execFileSync } from 'node:child_process';
import { randomUUID } from 'node:crypto';
import { cpSync, mkdtempSync, readFileSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { PrismaClient } from '@prisma/client';
import { CredentialsUnreadableError } from '@/domain/errors/credentials-unreadable.error';
import { TokenCipher } from '@/infrastructure/security/token-cipher';
import { PrismaSpotifyCredentialRepository } from './prisma-spotify-credential.repository';
import { PrismaUserRepository } from './prisma-user.repository';
import type { PrismaService } from './prisma.service';

const databaseUrl = process.env.POSTGRES_TEST_URL;
if (!databaseUrl && process.env.REQUIRE_POSTGRES_TESTS === 'true') {
  throw new Error('POSTGRES_TEST_URL is required to test the migrations');
}
const describeWithPostgres = databaseUrl ? describe : describe.skip;

const PRISMA = join(__dirname, '../../../prisma');
const PRISMA_CLI = require.resolve('prisma/build/index.js');
const LIFECYCLE = '20261211000000_spotify_oauth_lifecycle';
const TERMS = '20261212000000_terms_acceptance';
const PREVIOUS = [
  '20260731211000_init',
  '20260927043527_drop_missing_on_spotify',
  '20261210000000_minimize_spotify_content',
];

const KEY = Buffer.alloc(32, 5);
const OTHER_KEY = Buffer.alloc(32, 6);
const LEGACY_ACCESS = 'legacy-access-token';
const LEGACY_REFRESH = 'legacy-refresh-token';
const ROTATING_ACCESS = 'rotating-access-token';
const ROTATING_REFRESH = 'rotating-refresh-token';
const EMAIL = 'listener@example.invalid';

function migrationsCopy() {
  const directory = mkdtempSync(join(tmpdir(), 'melofuse-migrations-'));
  const add = (path: string) =>
    cpSync(join(PRISMA, path), join(directory, path), { recursive: true });
  add('schema.prisma');
  add('migrations/migration_lock.toml');
  PREVIOUS.forEach((migration) => add(`migrations/${migration}`));
  return {
    directory,
    include: (migration: string) => add(`migrations/${migration}`),
  };
}

function migrateDeploy(directory: string, url: string): void {
  execFileSync(
    process.execPath,
    [
      PRISMA_CLI,
      'migrate',
      'deploy',
      '--schema',
      join(directory, 'schema.prisma'),
    ],
    { env: { ...process.env, DATABASE_URL: url }, stdio: 'pipe' },
  );
}

describeWithPostgres('Spotify OAuth lifecycle against Postgres', () => {
  const schema = `oauth_${randomUUID().replaceAll('-', '')}`;
  let prisma: PrismaClient;
  let release: ReturnType<typeof migrationsCopy>;
  let cipher: TokenCipher;
  let credentials: PrismaSpotifyCredentialRepository;
  let users: PrismaUserRepository;

  const rows = <T>(query: string) => prisma.$queryRawUnsafe<T[]>(query);

  const insertLegacy = (id: string, email: string | null = EMAIL) =>
    prisma.$executeRawUnsafe(
      `INSERT INTO "users" ("id", "spotifyId", "displayName", "email", "accessToken", "refreshToken", "tokenExpiresAt", "updatedAt")
       VALUES ($1, $2, 'Synthetic', $3, '${LEGACY_ACCESS}', '${LEGACY_REFRESH}', now(), now())`,
      id,
      `spotify-${id}`,
      email,
    );

  beforeAll(async () => {
    const target = new URL(databaseUrl!);
    target.searchParams.set('schema', schema);
    release = migrationsCopy();
    migrateDeploy(release.directory, target.toString());

    target.searchParams.set('connection_limit', '5');
    prisma = new PrismaClient({ datasourceUrl: target.toString() });
    await insertLegacy('legacy-1');
    await insertLegacy('legacy-2', null);

    release.include(LIFECYCLE);
    release.include(TERMS);
    migrateDeploy(release.directory, target.toString());

    cipher = new TokenCipher(KEY);
    credentials = new PrismaSpotifyCredentialRepository(
      prisma as unknown as PrismaService,
      cipher,
    );
    users = new PrismaUserRepository(
      prisma as unknown as PrismaService,
      cipher,
    );
  }, 60_000);

  afterAll(async () => {
    await prisma.$executeRawUnsafe(`DROP SCHEMA "${schema}" CASCADE`);
    await prisma.$disconnect();
    rmSync(release.directory, { recursive: true, force: true });
  });

  describe('migration', () => {
    it('keeps the accounts that held plaintext tokens but no longer reads those tokens', async () => {
      await expect(credentials.find('legacy-1')).rejects.toBeInstanceOf(
        CredentialsUnreadableError,
      );
      await expect(
        rows('SELECT "id" FROM "users" WHERE "id" LIKE \'legacy-%\''),
      ).resolves.toHaveLength(2);
    });

    it('scrubs every stored email address', async () => {
      await expect(
        rows('SELECT "id" FROM "users" WHERE "email" IS NOT NULL'),
      ).resolves.toEqual([]);
    });

    it('lets the previous release keep inserting accounts while it drains', async () => {
      await insertLegacy('old-release', EMAIL);

      await expect(
        rows('SELECT "id" FROM "users" WHERE "id" = \'old-release\''),
      ).resolves.toHaveLength(1);
      await prisma.user.deleteMany({ where: { id: 'old-release' } });
    });
  });

  describe('credential re-encryption', () => {
    const encrypted = (id: string) =>
      users.upsertWithTokens({
        id,
        spotifyId: `spotify-${id}`,
        displayName: 'Synthetic',
        accessToken: ROTATING_ACCESS,
        refreshToken: ROTATING_REFRESH,
        tokenExpiresAt: new Date('2030-01-01T00:00:00Z'),
        authorizedAt: new Date('2026-12-01T00:00:00Z'),
        authorizedClientId: 'client-1',
      });

    it('reports a surviving plaintext row as unreadable and neither rewrites nor deletes it', async () => {
      await expect(credentials.reencryptOutdated(25)).resolves.toEqual({
        reencrypted: 0,
        unreadable: 2,
      });

      const stored = await rows<{ accessToken: string; refreshToken: string }>(
        'SELECT "accessToken", "refreshToken" FROM "users" WHERE "id" LIKE \'legacy-%\'',
      );
      expect(stored).toHaveLength(2);
      expect(stored.every((row) => row.accessToken === LEGACY_ACCESS)).toBe(
        true,
      );
      expect(stored.every((row) => row.refreshToken === LEGACY_REFRESH)).toBe(
        true,
      );
    });

    it('is idempotent for rows already under the current key', async () => {
      await prisma.user.deleteMany({
        where: { id: { startsWith: 'legacy-' } },
      });
      await encrypted('rotating-1');
      await encrypted('rotating-2');

      await expect(credentials.reencryptOutdated(25)).resolves.toEqual({
        reencrypted: 0,
        unreadable: 0,
      });
    });

    it('moves rows to a new key and counts the ones it cannot read', async () => {
      const rotated = new PrismaSpotifyCredentialRepository(
        prisma as unknown as PrismaService,
        new TokenCipher(OTHER_KEY, KEY),
      );
      await expect(rotated.reencryptOutdated(25)).resolves.toEqual({
        reencrypted: 2,
        unreadable: 0,
      });
      await expect(rotated.find('rotating-1')).resolves.toMatchObject({
        accessToken: ROTATING_ACCESS,
        refreshToken: ROTATING_REFRESH,
      });

      await expect(credentials.reencryptOutdated(25)).resolves.toEqual({
        reencrypted: 0,
        unreadable: 2,
      });
      await expect(
        rows('SELECT "id" FROM "users" WHERE "id" LIKE \'rotating-%\''),
      ).resolves.toHaveLength(2);
    });
  });

  describe('re-encryption during a refresh lease', () => {
    const rotatedRepository = () =>
      new PrismaSpotifyCredentialRepository(
        prisma as unknown as PrismaService,
        new TokenCipher(OTHER_KEY, KEY),
      );
    const renewedTokens = {
      accessToken: 'renewed-access-token',
      refreshToken: 'renewed-refresh-token',
      tokenExpiresAt: new Date('2030-06-01T00:00:00Z'),
    };

    beforeAll(async () => {
      await prisma.user.deleteMany({
        where: { id: { startsWith: 'lease-' } },
      });
    });

    it('leaves a leased row alone so the in-flight rotation still lands', async () => {
      await users.upsertWithTokens({
        id: 'lease-1',
        spotifyId: 'spotify-lease-1',
        displayName: 'Synthetic',
        accessToken: ROTATING_ACCESS,
        refreshToken: ROTATING_REFRESH,
        tokenExpiresAt: new Date('2030-01-01T00:00:00Z'),
        authorizedAt: new Date('2026-12-01T00:00:00Z'),
        authorizedClientId: 'client-1',
      });
      const stored = (await credentials.find('lease-1'))!;
      const startedAt = new Date();
      await expect(
        credentials.claimRefresh('lease-1', null, startedAt),
      ).resolves.toBe(true);

      await expect(rotatedRepository().reencryptOutdated(25)).resolves.toEqual({
        reencrypted: 0,
        unreadable: 0,
      });

      await expect(
        credentials.rotate(
          'lease-1',
          stored.revision,
          renewedTokens,
          new Date(),
        ),
      ).resolves.toBe(true);
      await expect(credentials.find('lease-1')).resolves.toMatchObject({
        refreshToken: renewedTokens.refreshToken,
        refreshStartedAt: null,
      });
    });

    it('re-encrypts the same row once the lease is released', async () => {
      await expect(rotatedRepository().reencryptOutdated(25)).resolves.toEqual({
        reencrypted: 1,
        unreadable: 0,
      });
      await expect(rotatedRepository().find('lease-1')).resolves.toMatchObject({
        refreshToken: renewedTokens.refreshToken,
      });
    });
  });

  describe('account storage', () => {
    const account = (id: string, spotifyId: string) => ({
      id,
      spotifyId,
      displayName: 'Synthetic',
      accessToken: 'access-1',
      refreshToken: 'refresh-1',
      tokenExpiresAt: new Date('2030-01-01T00:00:00Z'),
      authorizedAt: new Date('2026-12-01T00:00:00Z'),
      authorizedClientId: 'client-1',
    });

    it('never stores a token in plaintext', async () => {
      await users.upsertWithTokens(account('store-1', 'spotify-store-1'));

      const [row] = await rows<{ accessToken: string; refreshToken: string }>(
        `SELECT "accessToken", "refreshToken" FROM "users" WHERE "id" = 'store-1'`,
      );
      expect(row.accessToken).toMatch(/^v1\./);
      expect(row.refreshToken).toMatch(/^v1\./);
      expect(JSON.stringify(row)).not.toContain('refresh-1');
    });

    it('does not decrypt a ciphertext moved onto another account', async () => {
      await users.upsertWithTokens(account('store-2', 'spotify-store-2'));
      await prisma.$executeRawUnsafe(
        `UPDATE "users" SET "refreshToken" = (SELECT "refreshToken" FROM "users" WHERE "id" = 'store-1') WHERE "id" = 'store-2'`,
      );

      await expect(credentials.find('store-2')).rejects.toThrow();
    });

    it('clears the rejection when the account reconnects', async () => {
      const id = 'store-3';
      const spotifyId = 'spotify-store-3';
      await users.upsertWithTokens(account(id, spotifyId));
      const stored = await credentials.find(id);
      await credentials.discard(id, stored!.revision, new Date());
      await expect(users.findById(id)).resolves.toMatchObject({
        reconnectRequired: true,
      });

      await users.upsertWithTokens(account(id, spotifyId));

      await expect(users.findById(id)).resolves.toMatchObject({
        reconnectRequired: false,
      });
      const [row] = await rows<{ rejected: Date | null }>(
        `SELECT "credentialsRejectedAt" AS rejected FROM "users" WHERE "id" = '${id}'`,
      );
      expect(row.rejected).toBeNull();
    });
  });

  describe('compare-and-set', () => {
    const tokens = (suffix: string) => ({
      accessToken: `access-${suffix}`,
      refreshToken: `refresh-${suffix}`,
      tokenExpiresAt: new Date('2030-01-01T00:00:00Z'),
    });

    async function connected(id: string) {
      await users.upsertWithTokens({
        id,
        spotifyId: `spotify-${id}`,
        displayName: 'Synthetic',
        imageUrl: 'https://example.invalid/avatar.png',
        ...tokens('first'),
        authorizedAt: new Date('2026-12-01T00:00:00Z'),
        authorizedClientId: 'client-1',
      });
      return (await credentials.find(id))!;
    }

    it('lets exactly one concurrent instance claim the refresh', async () => {
      await connected('cas-1');

      const claims = await Promise.all(
        Array.from({ length: 5 }, (_, index) =>
          credentials.claimRefresh('cas-1', null, new Date(1_000 + index)),
        ),
      );

      expect(claims.filter(Boolean)).toHaveLength(1);
    });

    it('rotates once and refuses a second writer holding the old revision', async () => {
      const { revision } = await connected('cas-2');

      await expect(
        credentials.rotate('cas-2', revision, tokens('second'), new Date()),
      ).resolves.toBe(true);
      await expect(
        credentials.rotate('cas-2', revision, tokens('third'), new Date()),
      ).resolves.toBe(false);
      await expect(credentials.find('cas-2')).resolves.toMatchObject({
        refreshToken: 'refresh-second',
      });
    });

    it('never recreates credentials of a deleted account', async () => {
      const { revision } = await connected('cas-3');
      await users.deleteById('cas-3');

      await expect(
        credentials.rotate('cas-3', revision, tokens('late'), new Date()),
      ).resolves.toBe(false);
      await expect(users.findById('cas-3')).resolves.toBeNull();
    });

    it('does not discard credentials that were replaced meanwhile', async () => {
      const { revision } = await connected('cas-4');
      await credentials.rotate('cas-4', revision, tokens('fresh'), new Date());

      await expect(
        credentials.discard('cas-4', revision, new Date()),
      ).resolves.toBe(false);
      await expect(credentials.find('cas-4')).resolves.not.toBeNull();
      await expect(users.findById('cas-4')).resolves.toMatchObject({
        displayName: 'Synthetic',
        imageUrl: 'https://example.invalid/avatar.png',
      });
    });
  });

  describe('rejected authorizations', () => {
    it('keeps the account, only without credentials, however old the grant', async () => {
      await users.upsertWithTokens({
        id: 'rejected-1',
        spotifyId: 'spotify-rejected-1',
        displayName: 'Synthetic',
        accessToken: 'a',
        refreshToken: 'r',
        tokenExpiresAt: new Date(),
        authorizedAt: new Date('2020-01-01T00:00:00Z'),
        authorizedClientId: 'client-1',
      });
      const stored = await credentials.find('rejected-1');

      await credentials.discard(
        'rejected-1',
        stored!.revision,
        new Date('2020-02-01T00:00:00Z'),
      );

      await expect(credentials.find('rejected-1')).resolves.toBeNull();
      await expect(users.findById('rejected-1')).resolves.toMatchObject({
        reconnectRequired: true,
      });
      await expect(
        credentials.listDueForValidation(new Date(), 25),
      ).resolves.not.toContain('rejected-1');
    });
  });

  describe('profile of a rejected authorization', () => {
    const account = (id: string) => ({
      id,
      spotifyId: `spotify-${id}`,
      displayName: 'Synthetic',
      imageUrl: 'https://example.invalid/avatar.png',
      accessToken: 'access-1',
      refreshToken: 'refresh-1',
      tokenExpiresAt: new Date('2030-01-01T00:00:00Z'),
      authorizedAt: new Date('2026-12-01T00:00:00Z'),
      authorizedClientId: 'client-1',
    });
    const ERASED_OR_RECORDED = [
      'accessToken',
      'refreshToken',
      'authorizedAt',
      'authorizedClientId',
      'refreshStartedAt',
      'credentialsRejectedAt',
      'displayName',
      'imageUrl',
      'updatedAt',
    ];

    const stored = async (id: string) => ({
      user: (
        await rows<Record<string, unknown>>(
          `SELECT * FROM "users" WHERE "id" = '${id}'`,
        )
      )[0],
      playlists: await rows(
        `SELECT * FROM "playlists" WHERE "userId" = '${id}'`,
      ),
      seedUsages: await rows(
        `SELECT * FROM "seed_usages" WHERE "userId" = '${id}'`,
      ),
      usageStats: await rows(
        `SELECT * FROM "user_usage_stats" WHERE "userId" = '${id}'`,
      ),
    });

    const untouched = (user: Record<string, unknown>) =>
      Object.fromEntries(
        Object.entries(user).filter(
          ([column]) => !ERASED_OR_RECORDED.includes(column),
        ),
      );

    it('erases name and image with the tokens and keeps everything else', async () => {
      const id = 'profile-1';
      await users.upsertWithTokens(account(id));
      await users.recordTermsAcceptance(id, 'terms-1', new Date());
      await prisma.$executeRawUnsafe(
        `INSERT INTO "playlists" ("id", "userId", "name", "kind", "spotifyId", "spotifyUrl", "seeds", "generation", "updatedAt")
         VALUES ('playlist-${id}', '${id}', 'Synthetic', 'artist_mix', 'publication-1', 'https://example.invalid/playlist/publication-1', '[{"id":"artist-1","name":"Synthetic Artist"}]', '{}', now())`,
      );
      await prisma.$executeRawUnsafe(
        `INSERT INTO "seed_usages" ("id", "userId", "kind", "seedKey", "name", "useCount", "lastUsedAt", "updatedAt")
         VALUES ('seed-${id}', '${id}', 'ARTIST', 'artist-1', 'Synthetic Artist', 2, now(), now())`,
      );
      await prisma.$executeRawUnsafe(
        `INSERT INTO "user_usage_stats" ("userId", "artistMixCount", "updatedAt")
         VALUES ('${id}', 2, now())`,
      );
      const before = await stored(id);
      const { revision } = (await credentials.find(id))!;

      await expect(credentials.discard(id, revision, new Date())).resolves.toBe(
        true,
      );

      const after = await stored(id);
      expect(after.user).toMatchObject({
        accessToken: null,
        refreshToken: null,
        displayName: '\u2014',
        imageUrl: null,
      });
      expect(String(after.user.displayName).trim()).not.toBe('');
      expect(untouched(after.user)).toEqual(untouched(before.user));
      expect(after.playlists).toEqual(before.playlists);
      expect(after.seedUsages).toEqual(before.seedUsages);
      expect(after.usageStats).toEqual(before.usageStats);
      await expect(users.findById(id)).resolves.toMatchObject({
        spotifyId: `spotify-${id}`,
        displayName: '',
        imageUrl: undefined,
        reconnectRequired: true,
      });
    });

    it('restores name and image on the same account at the next sign-in', async () => {
      const id = 'profile-2';
      await users.upsertWithTokens(account(id));
      const { revision } = (await credentials.find(id))!;
      await credentials.discard(id, revision, new Date());

      await expect(
        users.upsertWithTokens({
          ...account('a-new-id'),
          spotifyId: `spotify-${id}`,
        }),
      ).resolves.toMatchObject({
        id,
        displayName: 'Synthetic',
        imageUrl: 'https://example.invalid/avatar.png',
        reconnectRequired: false,
      });
    });
  });

  describe('restore quarantine', () => {
    it('strips credentials from every restored account without deleting any', async () => {
      await users.upsertWithTokens({
        id: 'restored-1',
        spotifyId: 'spotify-restored-1',
        displayName: 'Synthetic',
        accessToken: 'a',
        refreshToken: 'r',
        tokenExpiresAt: new Date(),
        authorizedAt: new Date(),
        authorizedClientId: 'client-1',
      });
      const sql = readFileSync(
        join(PRISMA, 'maintenance', 'quarantine-restored-accounts.sql'),
        'utf8',
      );

      await prisma.$executeRawUnsafe(
        sql.replaceAll(/^--.*$/gm, '').replace(/;\s*$/, ''),
      );

      await expect(credentials.find('restored-1')).resolves.toBeNull();
      const [row] = await rows<{ rejected: boolean }>(
        `SELECT "credentialsRejectedAt" IS NOT NULL AS rejected FROM "users" WHERE "id" = 'restored-1'`,
      );
      expect(row.rejected).toBe(true);
      await expect(users.findById('restored-1')).resolves.toMatchObject({
        reconnectRequired: true,
      });
      await expect(
        rows(`SELECT 1 FROM "users" WHERE "accessToken" IS NOT NULL`),
      ).resolves.toEqual([]);
    });
  });
});
