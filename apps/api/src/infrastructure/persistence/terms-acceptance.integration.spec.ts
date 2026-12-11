import { execFileSync } from 'node:child_process';
import { randomBytes, randomUUID } from 'node:crypto';
import { cpSync, mkdtempSync, readdirSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { PrismaClient } from '@prisma/client';
import { TokenCipher } from '@/infrastructure/security/token-cipher';
import { PrismaUserRepository } from './prisma-user.repository';
import type { PrismaService } from './prisma.service';

const databaseUrl = process.env.POSTGRES_TEST_URL;
if (!databaseUrl && process.env.REQUIRE_POSTGRES_TESTS === 'true') {
  throw new Error('POSTGRES_TEST_URL is required to test the migrations');
}
const describeWithPostgres = databaseUrl ? describe : describe.skip;

const PRISMA = join(__dirname, '../../../prisma');
const PRISMA_CLI = require.resolve('prisma/build/index.js');
const TERMS = '20261212000000_terms_acceptance';

function migrationsCopy(include: (name: string) => boolean) {
  const directory = mkdtempSync(join(tmpdir(), 'blendify-terms-migrations-'));
  const add = (path: string) =>
    cpSync(join(PRISMA, path), join(directory, path), { recursive: true });
  add('schema.prisma');
  add('migrations/migration_lock.toml');
  readdirSync(join(PRISMA, 'migrations'), { withFileTypes: true })
    .filter((entry) => entry.isDirectory() && include(entry.name))
    .forEach((entry) => add(`migrations/${entry.name}`));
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

describeWithPostgres('Terms acceptance against Postgres', () => {
  const schema = `terms_${randomUUID().replaceAll('-', '')}`;
  let prisma: PrismaClient;
  let release: ReturnType<typeof migrationsCopy>;
  let users: PrismaUserRepository;

  const insertAccount = (id: string, withTerms = false) =>
    withTerms
      ? prisma.$executeRawUnsafe(
          `INSERT INTO "users" ("id", "spotifyId", "displayName", "tokenExpiresAt", "updatedAt", "termsVersion", "termsAcceptedAt")
           VALUES ($1, $2, 'Synthetic', now(), now(), '2026-12-11', now())`,
          id,
          `spotify-${id}`,
        )
      : prisma.$executeRawUnsafe(
          `INSERT INTO "users" ("id", "spotifyId", "displayName", "tokenExpiresAt", "updatedAt")
           VALUES ($1, $2, 'Synthetic', now(), now())`,
          id,
          `spotify-${id}`,
        );

  beforeAll(async () => {
    const target = new URL(databaseUrl!);
    target.searchParams.set('schema', schema);
    release = migrationsCopy((name) => name !== TERMS);
    migrateDeploy(release.directory, target.toString());

    target.searchParams.set('connection_limit', '5');
    prisma = new PrismaClient({ datasourceUrl: target.toString() });
    await insertAccount('existing-1');
    await insertAccount('existing-2');

    release.include(TERMS);
    migrateDeploy(release.directory, target.toString());

    users = new PrismaUserRepository(
      prisma as unknown as PrismaService,
      new TokenCipher(randomBytes(32)),
    );
  }, 60_000);

  afterAll(async () => {
    await prisma.$executeRawUnsafe(`DROP SCHEMA "${schema}" CASCADE`);
    await prisma.$disconnect();
    rmSync(release.directory, { recursive: true, force: true });
  });

  it('keeps existing accounts and leaves them without an acceptance record', async () => {
    const found = await users.findById('existing-1');

    expect(found).toMatchObject({ id: 'existing-1', displayName: 'Synthetic' });
    expect(found?.termsVersion).toBeUndefined();
    expect(found?.termsAcceptedAt).toBeUndefined();
    await expect(prisma.user.count()).resolves.toBe(2);
  });

  it('records the version and time for one account only', async () => {
    const acceptedAt = new Date('2026-12-12T10:00:00.000Z');

    await expect(
      users.recordTermsAcceptance('existing-1', '2026-12-11', acceptedAt),
    ).resolves.toBe(true);

    await expect(users.findById('existing-1')).resolves.toMatchObject({
      termsVersion: '2026-12-11',
      termsAcceptedAt: acceptedAt,
    });
    const other = await users.findById('existing-2');
    expect(other?.termsVersion).toBeUndefined();
  });

  it('replaces the stored version when a newer one is accepted', async () => {
    const acceptedAt = new Date('2027-01-05T09:30:00.000Z');

    await users.recordTermsAcceptance('existing-1', '2027-01-01', acceptedAt);

    await expect(users.findById('existing-1')).resolves.toMatchObject({
      termsVersion: '2027-01-01',
      termsAcceptedAt: acceptedAt,
    });
  });

  it('reports that nothing was recorded for an unknown account', async () => {
    await expect(
      users.recordTermsAcceptance('missing', '2026-12-11', new Date()),
    ).resolves.toBe(false);
  });

  it('lets the previous release keep inserting accounts while it drains', async () => {
    await prisma.$executeRawUnsafe(
      `INSERT INTO "users" ("id", "spotifyId", "displayName", "tokenExpiresAt", "updatedAt")
       VALUES ('old-release', 'spotify-old-release', 'Synthetic', now(), now())`,
    );

    await expect(users.findById('old-release')).resolves.not.toBeNull();
  });

  it('survives account re-authorization without losing the acceptance', async () => {
    await insertAccount('returning', true);

    await users.upsertWithTokens({
      id: randomUUID(),
      spotifyId: 'spotify-returning',
      displayName: 'Synthetic again',
      accessToken: 'access',
      refreshToken: 'refresh',
      tokenExpiresAt: new Date(),
      authorizedAt: new Date(),
      authorizedClientId: 'client-1',
    });

    await expect(users.findById('returning')).resolves.toMatchObject({
      displayName: 'Synthetic again',
      termsVersion: '2026-12-11',
    });
  });
});
