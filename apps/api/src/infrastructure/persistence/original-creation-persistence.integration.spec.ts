import { cpSync, mkdtempSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { PrismaClient } from '@prisma/client';
import {
  MIGRATIONS_DIR,
  PRISMA_DIR,
  migrationNames,
  migrationSql,
  requirePostgresForTests,
  testDatabaseUrl,
  TestDatabases,
  type TestDatabase,
} from './postgres-database.testing';

const RESET = '20261215000000_original_creation_persistence';
const describeWithPostgres = requirePostgresForTests()
  ? describe
  : describe.skip;

describeWithPostgres('original creation persistence', () => {
  const databases = new TestDatabases(testDatabaseUrl!);
  const scratch: string[] = [];

  beforeAll(() => databases.prepare());
  afterAll(() => {
    databases.dropAll();
    scratch.forEach((path) => rmSync(path, { recursive: true, force: true }));
  });

  function databaseBeforeReset(): TestDatabase {
    const copy = mkdtempSync(join(tmpdir(), 'blendify-library-reset-'));
    scratch.push(copy);
    cpSync(join(PRISMA_DIR, 'schema.prisma'), join(copy, 'schema.prisma'));
    cpSync(
      join(MIGRATIONS_DIR, 'migration_lock.toml'),
      join(copy, 'migrations/migration_lock.toml'),
    );
    for (const name of migrationNames().filter(
      (migration) => migration < RESET,
    )) {
      cpSync(join(MIGRATIONS_DIR, name), join(copy, 'migrations', name), {
        recursive: true,
      });
    }
    const db = databases.empty('reset');
    databases.migrate(db.name, copy);
    return db;
  }

  it('drops local playlists and keeps the account, stats, seeds and migration history', () => {
    const db = databaseBeforeReset();
    db.sql(
      `INSERT INTO users ("id", "spotifyId", "displayName", "accessToken", "refreshToken", "tokenExpiresAt", "updatedAt")
       VALUES ('user-a', 'spotify-user-a', 'Synthetic', 'v1.k.access', 'v1.k.refresh', now(), now());
       INSERT INTO user_usage_stats ("userId", "artistMixCount", "genreMixCount", "updatedAt")
       VALUES ('user-a', 4, 1, now());
       INSERT INTO seed_usages ("id", "userId", "kind", "seedKey", "name", "useCount", "lastUsedAt", "updatedAt")
       VALUES ('seed-a', 'user-a', 'ARTIST', 'artist-1', 'Synthetic Artist', 3, now(), now());
       INSERT INTO playlists ("id", "userId", "name", "kind", "status", "seeds", "generation", "updatedAt")
       VALUES ('playlist-a', 'user-a', 'Old title', 'artist_mix', 'COMPLETED', '[]'::jsonb, '{}'::jsonb, now())`,
    );

    db.sql(migrationSql(RESET));

    expect(db.rows(`SELECT 1 FROM playlists`)).toEqual([]);
    expect(db.rows(`SELECT "artistMixCount" FROM user_usage_stats`)).toEqual([
      { artistMixCount: 4 },
    ]);
    expect(db.rows(`SELECT name FROM seed_usages`)).toEqual([
      { name: 'Synthetic Artist' },
    ]);
    expect(db.rows(`SELECT id FROM users`)).toEqual([{ id: 'user-a' }]);
    expect(db.rows(`SELECT "accessToken", "refreshToken" FROM users`)).toEqual([
      { accessToken: 'v1.k.access', refreshToken: 'v1.k.refresh' },
    ]);
    expect(
      db.rows(
        `SELECT migration_name FROM _prisma_migrations
         WHERE migration_name < '${RESET}'`,
      ).length,
    ).toBeGreaterThan(0);

    db.sql(
      `INSERT INTO playlists ("id", "userId", "name", "kind", "seeds", "generation", "updatedAt")
       VALUES ('playlist-b', 'user-a', 'New title', 'artist_mix', '[]'::jsonb, '{}'::jsonb, now());
       INSERT INTO playlist_covers ("playlistId", "image", "byteSize")
       VALUES ('playlist-b', '\\x010203'::bytea, 3)`,
    );
    expect(db.rows(`SELECT name FROM playlists`)).toEqual([
      { name: 'New title' },
    ]);
    db.sql(`DELETE FROM playlists WHERE id = 'playlist-b'`);
    expect(db.rows(`SELECT 1 FROM playlist_covers`)).toEqual([]);
    expect(
      db.rows(`SELECT 1 FROM pg_type WHERE typname = 'PlaylistStatus'`),
    ).toEqual([]);
    expect(
      db.rows(
        `SELECT column_name FROM information_schema.columns
         WHERE table_name = 'playlist_covers' ORDER BY column_name`,
      ),
    ).toEqual([
      { column_name: 'byteSize' },
      { column_name: 'createdAt' },
      { column_name: 'image' },
      { column_name: 'playlistId' },
    ]);
  });

  it('removes the cover when the playlist or the account is deleted', async () => {
    const db = databases.fresh();
    const prisma = new PrismaClient({ datasourceUrl: db.url });
    await prisma.user.create({
      data: {
        id: 'user-a',
        spotifyId: 'spotify-user-a',
        displayName: 'Synthetic',
        tokenExpiresAt: new Date(),
        playlists: {
          create: {
            id: 'playlist-a',
            name: 'Kept',
            kind: 'artist_mix',
            seeds: [],
            generation: {},
            cover: {
              create: { image: Uint8Array.from([1, 2, 3]), byteSize: 3 },
            },
          },
        },
      },
    });
    await prisma.user.create({
      data: {
        id: 'user-b',
        spotifyId: 'spotify-user-b',
        displayName: 'Other',
        tokenExpiresAt: new Date(),
        usageStats: { create: { artistMixCount: 2 } },
      },
    });

    await prisma.playlist.delete({ where: { id: 'playlist-a' } });
    expect(await prisma.playlistCover.count()).toBe(0);
    expect(await prisma.user.count()).toBe(2);

    await prisma.user.delete({ where: { id: 'user-b' } });
    expect(await prisma.userUsageStats.count()).toBe(0);
    expect(
      await prisma.user.findUnique({ where: { id: 'user-a' } }),
    ).not.toBeNull();
    await prisma.$disconnect();
  });
});
