import { execFileSync } from 'node:child_process';
import { randomUUID } from 'node:crypto';
import {
  cpSync,
  mkdtempSync,
  readFileSync,
  rmSync,
  writeFileSync,
} from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { PrismaClient } from '@prisma/client';
import { Playlist } from '@/domain/playlist/playlist.entity';
import { Track } from '@/domain/track/track.entity';
import { ArtistId } from '@/domain/value-objects/artist-id.vo';
import { TrackId } from '@/domain/value-objects/track-id.vo';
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
const MINIMIZATION = '20261210000000_minimize_spotify_content';
const PREVIOUS = [
  '20260731211000_init',
  '20260927043527_drop_missing_on_spotify',
];

const CDN = 'https://i.scdn.co/image/synthetic';

const settings = {
  version: 1,
  popularity: 'balanced',
  orderMode: 'random',
};

const noFilters = {
  region: null,
  femaleVocals: false,
  releaseRange: null,
  excludeLive: false,
};

const storedTrack = (id: string, durationMs: number) => ({
  id,
  name: `Song ${id}`,
  artistId: 'artist-1',
  artistName: 'Synthetic Artist',
  durationMs,
  popularity: 50,
  uri: `spotify:track:${id}`,
  albumName: 'Synthetic Album',
  albumImageUrl: CDN,
  previewUrl: `${CDN}.mp3`,
  isrc: 'ZZZZZ0000000',
});

const richArtist = {
  id: 'artist-1',
  name: 'Synthetic Artist',
  imageUrl: CDN,
  externalUrl: 'https://open.spotify.com/artist/artist-1',
};

const richTrackSeed = {
  id: 'track-9',
  name: 'Seed Song',
  artistId: 'artist-1',
  artistName: 'Synthetic Artist',
  albumImageUrl: CDN,
  uri: 'spotify:track:track-9',
  durationMs: 1_000,
  popularity: 80,
};

interface Fixture {
  id: string;
  kind: string;
  seeds: unknown;
  generation: unknown;
  tracks: unknown;
  trackCount: number;
  totalDurationMs: number;
  syncedTrackCount: number | null;
}

const fixtures: Fixture[] = [
  {
    id: 'artist-mix',
    kind: 'artist_mix',
    seeds: [
      { type: 'artist', ...richArtist },
      { type: 'artist', id: 'artist-2', name: 'Second', imageUrl: null },
    ],
    generation: {
      ...settings,
      kind: 'artist_mix',
      filters: noFilters,
      tracksPerSeed: 1,
      seeds: [richArtist, { id: 'artist-2', name: 'Second' }],
    },
    tracks: [storedTrack('t1', 1_000), storedTrack('t2', 2_000)],
    trackCount: 2,
    totalDurationMs: 3_000,
    syncedTrackCount: null,
  },
  {
    id: 'track-discovery-without-totals',
    kind: 'discover_track',
    seeds: [{ type: 'track', ...richTrackSeed }],
    generation: {
      ...settings,
      kind: 'discover_track',
      filters: noFilters,
      targetTrackCount: 20,
      seed: richTrackSeed,
    },
    tracks: [storedTrack('t1', 1_500), storedTrack('t2', 2_500)],
    trackCount: 0,
    totalDurationMs: 0,
    syncedTrackCount: null,
  },
  {
    id: 'stale-count',
    kind: 'artist_mix',
    seeds: [{ type: 'artist', id: 'artist-1', name: 'Synthetic Artist' }],
    generation: {
      ...settings,
      kind: 'artist_mix',
      filters: noFilters,
      tracksPerSeed: 5,
      seeds: [{ id: 'artist-1', name: 'Synthetic Artist' }],
    },
    tracks: [],
    trackCount: 5,
    totalDurationMs: 4_000,
    syncedTrackCount: 4,
  },
  {
    id: 'synced-genre-mix',
    kind: 'genre_mix',
    seeds: [{ type: 'genre', id: 'rock', name: 'Rock', imageUrl: CDN }],
    generation: {
      ...settings,
      kind: 'genre_mix',
      filters: { ...noFilters, region: 'argentina' },
      tracksPerSeed: 10,
      seeds: [{ id: 'rock', name: 'Rock' }],
    },
    tracks: [storedTrack('t1', 1_000)],
    trackCount: 7,
    totalDurationMs: 7_000,
    syncedTrackCount: 7,
  },
  {
    id: 'legacy-unreadable',
    kind: 'artist_mix',
    seeds: { legacy: 'object instead of an array' },
    generation: { mode: 'before-versioned-recipes' },
    tracks: { legacy: true },
    trackCount: 0,
    totalDurationMs: 0,
    syncedTrackCount: null,
  },
  {
    id: 'legacy-odd-elements',
    kind: 'artist_mix',
    seeds: ['plain-string', null],
    generation: { kind: 'artist_mix', seeds: [], seed: 'plain-string' },
    tracks: [],
    trackCount: 0,
    totalDurationMs: 0,
    syncedTrackCount: null,
  },
];

function migrationsCopy(migrations: string[]) {
  const directory = mkdtempSync(join(tmpdir(), 'blendify-migrations-'));
  const add = (path: string) =>
    cpSync(join(PRISMA, path), join(directory, path), { recursive: true });
  add('schema.prisma');
  add('migrations/migration_lock.toml');
  const include = (migration: string) => add(`migrations/${migration}`);
  migrations.forEach(include);
  return { directory, include };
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

describeWithPostgres('Spotify content minimization against Postgres', () => {
  const schema = `minimization_${randomUUID().replaceAll('-', '')}`;
  let prisma: PrismaClient;
  let url: string;
  let release: ReturnType<typeof migrationsCopy>;

  async function runScript(file: string): Promise<void> {
    const sql = readFileSync(join(PRISMA, 'maintenance', file), 'utf8');
    for (const statement of sql.split(/;\s*$/m)) {
      if (statement.replaceAll(/^--.*$/gm, '').trim()) {
        await prisma.$executeRawUnsafe(statement);
      }
    }
  }

  function readRows<T>(query: string): Promise<T[]> {
    return prisma.$queryRawUnsafe<T[]>(query);
  }

  async function playlist(id: string) {
    const [row] = await readRows<
      Fixture & { name: string; imageUrl: string | null; spotifyId: string }
    >(`SELECT * FROM "playlists" WHERE "id" = '${id}'`);
    return row;
  }

  beforeAll(async () => {
    const target = new URL(databaseUrl!);
    target.searchParams.set('schema', schema);
    url = target.toString();
    release = migrationsCopy(PREVIOUS);
    migrateDeploy(release.directory, url);

    target.searchParams.set('connection_limit', '1');
    prisma = new PrismaClient({ datasourceUrl: target.toString() });
    await prisma.$executeRawUnsafe(`SET search_path TO "${schema}"`);

    await prisma.$executeRawUnsafe(
      `INSERT INTO "users" ("id", "spotifyId", "displayName", "accessToken", "refreshToken", "tokenExpiresAt", "updatedAt")
       VALUES ('user-1', 'synthetic', 'Synthetic', 'a', 'r', now(), now())`,
    );
    for (const fixture of fixtures) {
      await prisma.$executeRawUnsafe(
        `INSERT INTO "playlists" ("id", "userId", "name", "description", "spotifyId", "spotifyUrl", "kind", "status",
           "seeds", "tracks", "generation", "trackCount", "totalDurationMs", "syncedTrackCount", "imageUrl", "updatedAt")
         VALUES ($1, 'user-1', 'My own title', 'My own notes', $1, 'https://open.spotify.com/playlist/' || $1, $2, 'COMPLETED',
           $3::jsonb, $4::jsonb, $5::jsonb, $6, $7, $8, $9, now())`,
        fixture.id,
        fixture.kind,
        JSON.stringify(fixture.seeds),
        JSON.stringify(fixture.tracks),
        JSON.stringify(fixture.generation),
        fixture.trackCount,
        fixture.totalDurationMs,
        fixture.syncedTrackCount,
        CDN,
      );
    }
    await prisma.$executeRawUnsafe(
      `INSERT INTO "seed_usages" ("id", "userId", "kind", "seedKey", "name", "imageUrl", "useCount", "lastUsedAt", "updatedAt")
       VALUES ('usage-1', 'user-1', 'ARTIST', 'artist-1', 'Synthetic Artist', '${CDN}', 4, now(), now())`,
    );
    await prisma.$executeRawUnsafe(
      `INSERT INTO "user_usage_stats" ("userId", "artistMixCount", "genreMixCount", "updatedAt")
       VALUES ('user-1', 3, 2, now())`,
    );

    release.include(MINIMIZATION);
    migrateDeploy(release.directory, url);
  }, 60_000);

  afterAll(async () => {
    await prisma.$executeRawUnsafe(`DROP SCHEMA "${schema}" CASCADE`);
    await prisma.$disconnect();
    rmSync(release.directory, { recursive: true, force: true });
  });

  it('leaves no provider artwork, track list or preview link in any row', async () => {
    const dump = JSON.stringify([
      await readRows('SELECT * FROM "playlists"'),
      await readRows('SELECT * FROM "seed_usages"'),
    ]);

    expect(dump).not.toContain(CDN);
    expect(dump).not.toContain('spotify:track:');
    expect(dump).not.toContain('ZZZZZ0000000');
    expect(dump).not.toContain('Synthetic Album');
  });

  it('keeps every playlist, title, link and recipe setting', async () => {
    await expect(
      readRows('SELECT "id" FROM "playlists"'),
    ).resolves.toHaveLength(fixtures.length);
    const row = await playlist('artist-mix');

    expect(row).toMatchObject({
      name: 'My own title',
      spotifyId: 'artist-mix',
      imageUrl: null,
      tracks: [],
      seeds: [
        { type: 'artist', id: 'artist-1', name: 'Synthetic Artist' },
        { type: 'artist', id: 'artist-2', name: 'Second' },
      ],
    });
    expect(row.generation).toEqual({
      ...settings,
      kind: 'artist_mix',
      filters: noFilters,
      tracksPerSeed: 1,
      seeds: [
        { id: 'artist-1', name: 'Synthetic Artist' },
        { id: 'artist-2', name: 'Second' },
      ],
    });
  });

  it('backfills missing totals from the tracks before clearing them', async () => {
    await expect(
      playlist('track-discovery-without-totals'),
    ).resolves.toMatchObject({
      trackCount: 2,
      totalDurationMs: 4_000,
      syncedTrackCount: 2,
    });
    await expect(playlist('stale-count')).resolves.toMatchObject({
      trackCount: 4,
    });
    await expect(playlist('synced-genre-mix')).resolves.toMatchObject({
      trackCount: 7,
      totalDurationMs: 7_000,
      syncedTrackCount: 7,
    });
  });

  it('preserves records of unexpected shapes', async () => {
    await expect(playlist('legacy-unreadable')).resolves.toMatchObject({
      seeds: { legacy: 'object instead of an array' },
      generation: { mode: 'before-versioned-recipes' },
    });
    await expect(playlist('legacy-odd-elements')).resolves.toMatchObject({
      seeds: ['plain-string', null],
      generation: { kind: 'artist_mix', seeds: [], seed: 'plain-string' },
    });
  });

  it('keeps the usage counters and labels', async () => {
    await expect(
      readRows('SELECT * FROM "seed_usages"'),
    ).resolves.toMatchObject([
      { seedKey: 'artist-1', name: 'Synthetic Artist', useCount: 4 },
    ]);
    await expect(
      readRows('SELECT * FROM "user_usage_stats"'),
    ).resolves.toMatchObject([{ artistMixCount: 3, genreMixCount: 2 }]);
  });

  it('reads migrated recipes and saves new playlists through the repositories', async () => {
    const service = prisma as unknown as PrismaService;
    const playlists = new PrismaPlaylistRepository(service);

    const readable = await playlists.listLibrary('user-1', {});
    expect(readable.map(({ id }) => id).sort()).toEqual([
      'artist-mix',
      'stale-count',
      'synced-genre-mix',
      'track-discovery-without-totals',
    ]);

    await playlists.save(
      Playlist.create({
        id: 'saved-after',
        userId: 'user-1',
        name: 'New mix',
        seeds: [{ type: 'artist', ...richArtist }],
        tracks: [
          Track.create({
            id: TrackId.create('t3'),
            name: 'New Song',
            artistId: ArtistId.create('artist-1'),
            artistName: 'Synthetic Artist',
            durationMs: 5_000,
            popularity: 10,
            uri: 'spotify:track:t3',
            albumImageUrl: CDN,
          }),
        ],
        generation: {
          kind: 'artist_mix',
          version: 1,
          popularity: 'balanced',
          orderMode: 'random',
          filters: noFilters,
          tracksPerSeed: 1,
          seeds: [richArtist],
        },
      }),
    );
    await new PrismaUsageStatsRepository(service).recordMix({
      userId: 'user-1',
      kind: 'artist',
      seeds: [{ kind: 'artist', seedKey: 'artist-3', name: 'Third' }],
    });

    const row = await playlist('saved-after');
    expect(row).toMatchObject({
      tracks: [],
      imageUrl: null,
      trackCount: 1,
      totalDurationMs: 5_000,
    });
    expect(JSON.stringify(row)).not.toContain(CDN);
  });

  it('removes what the previous release writes while it still serves', async () => {
    await prisma.$executeRawUnsafe(
      `INSERT INTO "playlists" ("id", "userId", "name", "kind", "seeds", "tracks", "generation", "trackCount", "imageUrl", "updatedAt")
       VALUES ('written-late', 'user-1', 'Late', 'artist_mix', $1::jsonb, $2::jsonb, $3::jsonb, 1, $4, now())`,
      JSON.stringify([{ type: 'artist', ...richArtist }]),
      JSON.stringify([storedTrack('t4', 1_000)]),
      JSON.stringify({ kind: 'artist_mix', seeds: [richArtist] }),
      CDN,
    );
    await prisma.$executeRawUnsafe(
      `UPDATE "seed_usages" SET "imageUrl" = '${CDN}'`,
    );

    await runScript('scrub-spotify-content.sql');
    await runScript('scrub-spotify-content.sql');

    const dump = JSON.stringify([
      await readRows('SELECT * FROM "playlists"'),
      await readRows('SELECT * FROM "seed_usages"'),
    ]);
    expect(dump).not.toContain(CDN);
    expect(dump).not.toContain('spotify:track:');
    await expect(playlist('written-late')).resolves.toMatchObject({
      trackCount: 1,
      syncedTrackCount: 1,
    });
  });

  it('restores the counts the previous release reads before a rollback', async () => {
    await prisma.$executeRawUnsafe(
      `UPDATE "playlists" SET "trackCount" = 12 WHERE "id" = 'artist-mix'`,
    );

    await runScript('prepare-api-rollback.sql');

    await expect(playlist('artist-mix')).resolves.toMatchObject({
      syncedTrackCount: 12,
    });
  });

  it('lets the previous release run its pre-deploy again', () => {
    const previous = migrationsCopy(PREVIOUS);

    expect(migrateDeploy(previous.directory, url)).toContain(
      'No pending migrations',
    );
    rmSync(previous.directory, { recursive: true, force: true });
  });

  it('changes nothing when the migration fails halfway', async () => {
    const failing = `${schema}_failing`;
    const target = new URL(url);
    target.searchParams.set('schema', failing);
    const broken = migrationsCopy(PREVIOUS);
    migrateDeploy(broken.directory, target.toString());
    await prisma.$executeRawUnsafe(
      `INSERT INTO "${failing}"."users" ("id", "spotifyId", "displayName", "accessToken", "refreshToken", "tokenExpiresAt", "updatedAt")
       VALUES ('user-1', 'synthetic', 'Synthetic', 'a', 'r', now(), now())`,
    );
    await prisma.$executeRawUnsafe(
      `INSERT INTO "${failing}"."playlists" ("id", "userId", "name", "kind", "seeds", "tracks", "generation", "imageUrl", "updatedAt")
       VALUES ('kept', 'user-1', 'Kept', 'artist_mix', '[]', '[]', '{}', '${CDN}', now())`,
    );
    broken.include(MINIMIZATION);
    const sql = join(
      broken.directory,
      'migrations',
      MINIMIZATION,
      'migration.sql',
    );
    writeFileSync(sql, `${readFileSync(sql, 'utf8')}\nSELECT 1/0;\n`);

    expect(() => migrateDeploy(broken.directory, target.toString())).toThrow(
      /division by zero/,
    );

    await expect(
      readRows(`SELECT "imageUrl" FROM "${failing}"."playlists"`),
    ).resolves.toEqual([{ imageUrl: CDN }]);
    await prisma.$executeRawUnsafe(`DROP SCHEMA "${failing}" CASCADE`);
    rmSync(broken.directory, { recursive: true, force: true });
  }, 60_000);
});
