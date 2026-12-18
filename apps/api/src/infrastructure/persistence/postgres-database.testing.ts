import { execFileSync, spawnSync } from 'node:child_process';
import { randomUUID } from 'node:crypto';
import { readdirSync, readFileSync } from 'node:fs';
import { join } from 'node:path';
import { PrismaClient } from '@prisma/client';

export const PRISMA_DIR = join(__dirname, '../../../prisma');
export const MIGRATIONS_DIR = join(PRISMA_DIR, 'migrations');
export const LEDGER_MIGRATION = '20261214000000_account_deletion_ledger';

const PRISMA_CLI = require.resolve('prisma/build/index.js');

export const testDatabaseUrl = process.env.POSTGRES_TEST_URL;

export function postgresClientAvailable(): boolean {
  return spawnSync('psql', ['--version']).status === 0;
}

export function requirePostgresForTests(): boolean {
  const available = Boolean(testDatabaseUrl) && postgresClientAvailable();
  if (!available && process.env.REQUIRE_POSTGRES_TESTS === 'true') {
    throw new Error('POSTGRES_TEST_URL and a psql client are required');
  }
  return available;
}

function urlFor(base: string, database: string): string {
  const url = new URL(base);
  url.pathname = `/${database}`;
  url.search = '';
  return url.toString();
}

export function connectionEnv(base: string, database: string) {
  const url = new URL(base);
  return {
    PGHOST: url.hostname,
    PGPORT: url.port || '5432',
    PGUSER: decodeURIComponent(url.username),
    PGPASSWORD: decodeURIComponent(url.password),
    PGDATABASE: database,
  };
}

export class TestDatabase {
  readonly url: string;
  readonly env: Record<string, string>;

  constructor(
    base: string,
    readonly name: string,
  ) {
    this.url = urlFor(base, name);
    this.env = connectionEnv(base, name);
  }

  sql(statement: string): string {
    return execFileSync(
      'psql',
      ['-X', '-q', '-A', '-t', '-v', 'ON_ERROR_STOP=1', '-c', statement],
      { env: { ...process.env, ...this.env }, stdio: 'pipe' },
    ).toString();
  }

  rows<T = Record<string, unknown>>(query: string): T[] {
    const out = this.sql(
      `SELECT coalesce(json_agg(t), '[]'::json) FROM (${query}) t`,
    );
    return JSON.parse(out) as T[];
  }

  client(connectionLimit = 1): PrismaClient {
    const url = new URL(this.url);
    url.searchParams.set('connection_limit', String(connectionLimit));
    return new PrismaClient({ datasourceUrl: url.toString() });
  }

  snapshot(): unknown {
    return JSON.parse(
      this.sql(`SELECT json_build_object(
        'users', (SELECT json_agg(to_jsonb(x) ORDER BY "id") FROM users x),
        'playlists', (SELECT json_agg(to_jsonb(x) ORDER BY "id") FROM playlists x),
        'seedUsages', (SELECT json_agg(to_jsonb(x) ORDER BY "id") FROM seed_usages x),
        'stats', (SELECT json_agg(to_jsonb(x) ORDER BY "userId") FROM user_usage_stats x),
        'ledger', (SELECT json_agg(to_jsonb(x) ORDER BY "userId") FROM account_deletions x),
        'coverage', (SELECT json_agg(to_jsonb(x)) FROM deletion_ledger_coverage x),
        'migrations', (SELECT json_agg(migration_name ORDER BY migration_name) FROM _prisma_migrations),
        'triggers', (SELECT json_agg(tgname ORDER BY tgname) FROM pg_trigger WHERE NOT tgisinternal)
      )`),
    );
  }
}

export class TestDatabases {
  private readonly created: string[] = [];
  private template?: string;

  constructor(private readonly base: string) {}

  private admin(statement: string): void {
    execFileSync(
      'psql',
      ['-X', '-q', '-v', 'ON_ERROR_STOP=1', '-c', statement],
      {
        env: { ...process.env, ...connectionEnv(this.base, 'postgres') },
        stdio: 'pipe',
      },
    );
  }

  private uniqueName(label: string): string {
    const name = `ledger_${label}_${randomUUID().replaceAll('-', '').slice(0, 12)}`;
    this.created.push(name);
    return name;
  }

  prepare(): void {
    const name = this.uniqueName('template');
    this.admin(`CREATE DATABASE "${name}"`);
    this.migrate(name, PRISMA_DIR);
    this.template = name;
  }

  migrate(database: string, prismaDir: string): void {
    execFileSync(
      process.execPath,
      [
        PRISMA_CLI,
        'migrate',
        'deploy',
        '--schema',
        join(prismaDir, 'schema.prisma'),
      ],
      {
        env: { ...process.env, DATABASE_URL: urlFor(this.base, database) },
        stdio: 'pipe',
      },
    );
  }

  empty(label: string): TestDatabase {
    const name = this.uniqueName(label);
    this.admin(`CREATE DATABASE "${name}"`);
    return new TestDatabase(this.base, name);
  }

  fresh(): TestDatabase {
    const name = this.uniqueName('db');
    this.admin(`CREATE DATABASE "${name}" TEMPLATE "${this.template}"`);
    return new TestDatabase(this.base, name);
  }

  dropAll(): void {
    for (const name of this.created) {
      this.admin(`DROP DATABASE IF EXISTS "${name}" WITH (FORCE)`);
    }
  }
}

export function schemaDifference(database: TestDatabase): {
  status: number | null;
  report: string;
} {
  const diff = spawnSync(process.execPath, [
    PRISMA_CLI,
    'migrate',
    'diff',
    '--from-url',
    database.url,
    '--to-schema-datamodel',
    join(PRISMA_DIR, 'schema.prisma'),
    '--exit-code',
  ]);
  return {
    status: diff.status,
    report: `${diff.stdout.toString()}${diff.stderr.toString()}`.trim(),
  };
}

export function migrationNames(): string[] {
  return readdirSync(MIGRATIONS_DIR)
    .filter((name) => /^\d{14}_/.test(name))
    .sort();
}

export function migrationSql(name: string): string {
  return readFileSync(join(MIGRATIONS_DIR, name, 'migration.sql'), 'utf8');
}

export function insertUser(
  db: TestDatabase,
  id: string,
  spotifyId = `spotify-${id}`,
): void {
  db.sql(
    `INSERT INTO users ("id", "spotifyId", "displayName", "accessToken", "refreshToken", "tokenExpiresAt", "authorizedAt", "authorizedClientId", "updatedAt")
     VALUES ('${id}', '${spotifyId}', 'Synthetic ${id}', 'v1.k.access-${id}', 'v1.k.refresh-${id}', now(), now(), 'client-1', now());
     INSERT INTO user_usage_stats ("userId", "artistMixCount", "updatedAt") VALUES ('${id}', 2, now());
     INSERT INTO seed_usages ("id", "userId", "kind", "seedKey", "name", "useCount", "lastUsedAt", "updatedAt")
     VALUES ('seed-${id}', '${id}', 'ARTIST', 'artist-1', 'Synthetic Artist', 1, now(), now());
     INSERT INTO playlists ("id", "userId", "name", "kind", "seeds", "generation", "updatedAt")
     VALUES ('playlist-${id}', '${id}', 'Synthetic', 'artist_mix', '[]'::jsonb, '{}'::jsonb, now())`,
  );
}
