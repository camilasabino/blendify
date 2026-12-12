import { execFileSync } from 'node:child_process';
import { randomUUID } from 'node:crypto';
import { cpSync, mkdtempSync, readFileSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { PrismaClient } from '@prisma/client';
import { Playlist } from '@/domain/playlist/playlist.entity';
import { PrismaPlaylistRepository } from './prisma-playlist.repository';
import { PrismaUsageStatsRepository } from './prisma-usage-stats.repository';
import type { PrismaService } from './prisma.service';

const databaseUrl = process.env.POSTGRES_TEST_URL;
if (!databaseUrl && process.env.REQUIRE_POSTGRES_TESTS === 'true') {
  throw new Error('POSTGRES_TEST_URL is required to test the migrations');
}
const describeWithPostgres = databaseUrl ? describe : describe.skip;

const PRISMA = join(__dirname, '../../../prisma');
const PRISMA_CLI = require.resolve('prisma/build/index.js');
const DROP = '20261213000000_drop_legacy_spotify_content_columns';
const PREVIOUS = [
  '20260731211000_init',
  '20260927043527_drop_missing_on_spotify',
  '20261210000000_minimize_spotify_content',
  '20261211000000_spotify_oauth_lifecycle',
  '20261212000000_terms_acceptance',
];

const CDN = 'https://i.scdn.co/image/synthetic';
const GENERATION = {
  kind: 'artist_mix',
  version: 1,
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
};

const LEGACY_COLUMNS = [
  ['playlists', 'tracks'],
  ['playlists', 'imageUrl'],
  ['playlists', 'syncedTrackCount'],
  ['seed_usages', 'imageUrl'],
];

const RESIDUAL_DATA = [
  {
    name: 'a stored track list',
    sql: `UPDATE "playlists" SET "tracks" = '[{"id":"t1"}]' WHERE "id" = 'with-count'`,
  },
  {
    name: 'a playlist cover',
    sql: `UPDATE "playlists" SET "imageUrl" = '${CDN}' WHERE "id" = 'without-count'`,
  },
  {
    name: 'an artist image',
    sql: `UPDATE "seed_usages" SET "imageUrl" = '${CDN}'`,
  },
  {
    name: 'a synced count that differs from trackCount',
    sql: `UPDATE "playlists" SET "syncedTrackCount" = 9 WHERE "id" = 'with-count'`,
  },
];

function migrationsCopy() {
  const directory = mkdtempSync(join(tmpdir(), 'blendify-migrations-'));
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

function migrateDeploy(directory: string, url: string): string {
  return execFileSync(
    process.execPath,
    [
      PRISMA_CLI,
      'migrate',
      'deploy',
      '--schema',
      join(directory, 'schema.prisma'),
    ],
    { env: { ...process.env, DATABASE_URL: url }, stdio: 'pipe' },
  ).toString();
}

describeWithPostgres('Legacy Spotify column removal against Postgres', () => {
  const prefix = `legacy_${randomUUID().replaceAll('-', '')}`;
  const schemas: string[] = [];
  const copies: ReturnType<typeof migrationsCopy>[] = [];
  let admin: PrismaClient;

  const urlFor = (schema: string, connectionLimit = 1) => {
    const target = new URL(databaseUrl!);
    target.searchParams.set('schema', schema);
    target.searchParams.set('connection_limit', String(connectionLimit));
    return target.toString();
  };

  async function seededDatabase(name: string) {
    const schema = `${prefix}_${name}`;
    schemas.push(schema);
    const release = migrationsCopy();
    copies.push(release);
    migrateDeploy(release.directory, urlFor(schema));

    const prisma = new PrismaClient({ datasourceUrl: urlFor(schema) });
    await prisma.$executeRawUnsafe(`SET search_path TO "${schema}"`);
    await prisma.$executeRawUnsafe(
      `INSERT INTO "users" ("id", "spotifyId", "displayName", "imageUrl", "accessToken", "refreshToken", "tokenExpiresAt",
         "authorizedAt", "authorizedClientId", "credentialsCheckedAt", "credentialsRejectedAt", "termsVersion", "termsAcceptedAt", "updatedAt")
       VALUES ('user-1', 'synthetic', 'Synthetic', '${CDN}', 'v1.k.cipher-a', 'v1.k.cipher-r', now(),
         now(), 'client-1', now(), now(), '2026-12-12', now(), now())`,
    );
    for (const [id, trackCount, synced] of [
      ['with-count', 4, 4],
      ['without-count', 2, null],
    ] as const) {
      await prisma.$executeRawUnsafe(
        `INSERT INTO "playlists" ("id", "userId", "name", "description", "spotifyId", "spotifyUrl", "kind", "status",
           "seeds", "tracks", "generation", "trackCount", "totalDurationMs", "syncedTrackCount", "updatedAt")
         VALUES ($1, 'user-1', 'My own title', 'My own notes', $1, 'https://open.spotify.com/playlist/' || $1, 'artist_mix', 'COMPLETED',
           $2::jsonb, '[]'::jsonb, $3::jsonb, $4, 1000, $5, now())`,
        id,
        JSON.stringify([
          { type: 'artist', id: 'artist-1', name: 'Synthetic Artist' },
        ]),
        JSON.stringify(GENERATION),
        trackCount,
        synced,
      );
    }
    await prisma.$executeRawUnsafe(
      `INSERT INTO "seed_usages" ("id", "userId", "kind", "seedKey", "name", "useCount", "lastUsedAt", "updatedAt")
       VALUES ('usage-1', 'user-1', 'ARTIST', 'artist-1', 'Synthetic Artist', 4, now(), now())`,
    );
    await prisma.$executeRawUnsafe(
      `INSERT INTO "user_usage_stats" ("userId", "artistMixCount", "genreMixCount", "updatedAt")
       VALUES ('user-1', 3, 2, now())`,
    );

    release.include(DROP);
    return { schema, release, prisma, url: urlFor(schema) };
  }

  const snapshot = (prisma: PrismaClient) =>
    prisma.$queryRawUnsafe<unknown[]>(`
      SELECT
        (SELECT jsonb_agg(to_jsonb(u) ORDER BY u."id") FROM "users" u) AS users,
        (SELECT jsonb_agg(to_jsonb(p) - 'tracks' - 'imageUrl' - 'syncedTrackCount' ORDER BY p."id") FROM "playlists" p) AS playlists,
        (SELECT jsonb_agg(to_jsonb(s) - 'imageUrl' ORDER BY s."id") FROM "seed_usages" s) AS seed_usages,
        (SELECT jsonb_agg(to_jsonb(c)) FROM "user_usage_stats" c) AS stats
    `);

  const legacyColumnsIn = async (prisma: PrismaClient, schema: string) =>
    (
      await prisma.$queryRawUnsafe<
        { table_name: string; column_name: string }[]
      >(
        `SELECT table_name, column_name FROM information_schema.columns
         WHERE table_schema = '${schema}'
           AND ((table_name = 'playlists' AND column_name IN ('tracks', 'imageUrl', 'syncedTrackCount'))
             OR (table_name = 'seed_usages' AND column_name = 'imageUrl'))
         ORDER BY table_name, column_name`,
      )
    ).map((row) => [row.table_name, row.column_name]);

  beforeAll(() => {
    admin = new PrismaClient({ datasourceUrl: urlFor('public') });
  });

  afterAll(async () => {
    for (const schema of schemas) {
      await admin.$executeRawUnsafe(
        `DROP SCHEMA IF EXISTS "${schema}" CASCADE`,
      );
    }
    await admin.$disconnect();
    copies.forEach((copy) =>
      rmSync(copy.directory, { recursive: true, force: true }),
    );
  });

  it('removes the legacy columns and keeps every other record intact', async () => {
    const { schema, release, prisma, url } = await seededDatabase('clean');
    const before = await snapshot(prisma);
    await expect(legacyColumnsIn(prisma, schema)).resolves.toEqual(
      [...LEGACY_COLUMNS].sort(),
    );

    migrateDeploy(release.directory, url);

    await expect(legacyColumnsIn(prisma, schema)).resolves.toEqual([]);
    await expect(snapshot(prisma)).resolves.toEqual(before);
    await expect(
      prisma.$queryRawUnsafe(
        `SELECT "imageUrl", "termsVersion", "refreshToken" FROM "users"`,
      ),
    ).resolves.toEqual([
      {
        imageUrl: CDN,
        termsVersion: '2026-12-12',
        refreshToken: 'v1.k.cipher-r',
      },
    ]);
    expect(migrateDeploy(release.directory, url)).toContain(
      'No pending migrations',
    );
    await prisma.$disconnect();
  }, 90_000);

  it('works with the repositories of the current release', async () => {
    const { release, prisma, url } = await seededDatabase('repositories');
    migrateDeploy(release.directory, url);
    const service = prisma as unknown as PrismaService;
    const playlists = new PrismaPlaylistRepository(service);

    const library = await playlists.listLibrary('user-1', {});
    expect(library.map(({ id }) => id).sort()).toEqual([
      'with-count',
      'without-count',
    ]);
    expect(library.find(({ id }) => id === 'with-count')).toMatchObject({
      trackCount: 4,
    });

    await playlists.save(
      Playlist.create({
        id: 'saved-after',
        userId: 'user-1',
        name: 'New mix',
        seeds: [{ type: 'artist', id: 'artist-1', name: 'Synthetic Artist' }],
        tracks: [],
        generation: GENERATION as never,
      }),
    );
    await new PrismaUsageStatsRepository(service).recordMix({
      userId: 'user-1',
      kind: 'artist',
      seeds: [
        { kind: 'artist', seedKey: 'artist-1', name: 'Synthetic Artist' },
      ],
    });

    await expect(
      prisma.$queryRawUnsafe(
        `SELECT "useCount" FROM "seed_usages" WHERE "seedKey" = 'artist-1'`,
      ),
    ).resolves.toEqual([{ useCount: 5 }]);
    await expect(
      prisma.$queryRawUnsafe(`SELECT count(*)::int AS n FROM "playlists"`),
    ).resolves.toEqual([{ n: 3 }]);
    await prisma.$disconnect();
  }, 90_000);

  it('reports the residual data and the totals through the owner preflight', async () => {
    const { prisma } = await seededDatabase('preflight');
    const preflight = async () => {
      const sql = readFileSync(
        join(PRISMA, 'maintenance', 'preflight-drop-legacy-columns.sql'),
        'utf8',
      );
      const [row] = await prisma.$queryRawUnsafe<Record<string, unknown>[]>(
        sql
          .replaceAll(/^--.*$/gm, '')
          .trim()
          .replace(/;$/, ''),
      );
      return JSON.parse(
        JSON.stringify(row, (_, value: unknown) =>
          typeof value === 'bigint' ? Number(value) : value,
        ),
      ) as Record<string, unknown>;
    };

    await expect(preflight()).resolves.toEqual({
      latest_migration: PREVIOUS.at(-1),
      unfinished_migrations: 0,
      residual_playlist_tracks: 0,
      residual_playlist_images: 0,
      residual_seed_images: 0,
      residual_divergent_counts: 0,
      users: 1,
      users_with_credentials: 1,
      users_with_terms: 1,
      playlists: 2,
      songs: 6,
      seed_usages: 1,
      seed_uses: 4,
      artist_mixes: 3,
      genre_mixes: 2,
    });

    for (const { sql } of RESIDUAL_DATA) {
      await prisma.$executeRawUnsafe(sql);
    }
    await expect(preflight()).resolves.toMatchObject({
      residual_playlist_tracks: 1,
      residual_playlist_images: 1,
      residual_seed_images: 1,
      residual_divergent_counts: 1,
    });
    await prisma.$disconnect();
  }, 90_000);

  it.each(RESIDUAL_DATA)(
    'aborts without changing anything when it finds $name',
    async ({ name, sql }) => {
      const { schema, release, prisma, url } = await seededDatabase(
        name.replaceAll(/\W+/g, '_').slice(0, 20),
      );
      await prisma.$executeRawUnsafe(sql);
      const before = await snapshot(prisma);

      expect(() => migrateDeploy(release.directory, url)).toThrow(
        /Legacy Spotify columns still hold data/,
      );

      await expect(legacyColumnsIn(prisma, schema)).resolves.toEqual(
        [...LEGACY_COLUMNS].sort(),
      );
      await expect(snapshot(prisma)).resolves.toEqual(before);
      await prisma.$disconnect();
    },
    90_000,
  );
});
