import { execFileSync, spawn, spawnSync } from 'node:child_process';
import {
  chmodSync,
  existsSync,
  mkdirSync,
  mkdtempSync,
  readdirSync,
  readFileSync,
  rmSync,
  statSync,
  writeFileSync,
} from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import {
  insertUser,
  migrationNames,
  migrationSql,
  requirePostgresForTests,
  testDatabaseUrl,
  TestDatabases,
  type TestDatabase,
} from './postgres-database.testing';

// pg_dump and pg_restore are replaced by stubs here: the stubs only move bytes,
// everything else (the scripts, psql, the SQL and the transactions) is real.
// The archive is plain SQL that emulates what pg_restore prints.
const SCRIPTS = join(__dirname, '../../../scripts/backup');
const TABLES = [
  '_prisma_migrations',
  'users',
  'playlists',
  'seed_usages',
  'user_usage_stats',
  'account_deletions',
  'deletion_ledger_coverage',
];
const PRISMA_MIGRATIONS_DDL = `CREATE TABLE public._prisma_migrations (
  id varchar(36) PRIMARY KEY NOT NULL, checksum varchar(64) NOT NULL, finished_at timestamptz,
  migration_name varchar(255) NOT NULL, logs text, rolled_back_at timestamptz,
  started_at timestamptz NOT NULL DEFAULT now(), applied_steps_count integer NOT NULL DEFAULT 0);`;
interface ManifestJson {
  backupStartedAt: string;
  schema: { migrations: string[] };
  coverage: { lineageId: string; startedAt: string };
}

const FOOTER = '--\n-- PostgreSQL database dump complete\n--\n';

const PG_DUMP_STUB = `#!/usr/bin/env bash
for a in "$@"; do case "$a" in --file=*) out="\${a#--file=}";; esac; done
[ "\${STUB_DUMP_EXIT:-0}" = 0 ] || exit "$STUB_DUMP_EXIT"
cp "$STUB_DUMP_SOURCE" "$out"
`;
const PG_RESTORE_STUB = `#!/usr/bin/env bash
archive=""; out=""; list=no
for a in "$@"; do case "$a" in --list) list=yes;; --file=*) out="\${a#--file=}";; --*) ;; *) archive="$a";; esac; done
if [ "$list" = yes ]; then exit "\${STUB_LIST_EXIT:-0}"; fi
case "\${STUB_RESTORE_MODE:-ok}" in
  fail) head -n 3 "$archive" > "$out"; exit 1 ;;
  truncated) sed '/^-- PostgreSQL database dump complete$/,$d' "$archive" > "$out"; exit 0 ;;
esac
cp "$archive" "$out"
if [ -n "\${STUB_CONCURRENT_SQL:-}" ]; then
  psql -X -q -v ON_ERROR_STOP=1 -c "$STUB_CONCURRENT_SQL" >/dev/null 2>&1 &
  sleep 1
fi
`;

type Taken = { archive: string; manifest: string };

const describeWithPostgres = requirePostgresForTests()
  ? describe
  : describe.skip;

function emulatedDump(db: TestDatabase, tail = ''): string {
  const parts = [
    `SELECT pg_catalog.set_config('search_path', '', false);`,
    'SET search_path TO public;',
    ...migrationNames().map(migrationSql),
    'DELETE FROM public.deletion_ledger_coverage;',
    PRISMA_MIGRATIONS_DDL,
    ...TABLES.map(
      (table) =>
        `COPY public.${table} FROM stdin;\n${db.sql(`COPY ${table} TO STDOUT`)}\\.\n`,
    ),
    `SELECT pg_catalog.set_config('search_path', '', false);`,
    tail,
    FOOTER,
  ];
  return parts.join('\n');
}

describeWithPostgres('Backup and restore against Postgres', () => {
  const databases = new TestDatabases(testDatabaseUrl!);
  let root: string;
  let stubs: string;
  let tmp: string;
  let counter = 0;

  beforeAll(() => {
    databases.prepare();
    root = mkdtempSync(join(tmpdir(), 'blendify-restore-'));
    stubs = join(root, 'bin');
    tmp = join(root, 'tmp');
    mkdirSync(stubs);
    mkdirSync(tmp);
    writeFileSync(join(stubs, 'pg_dump'), PG_DUMP_STUB);
    writeFileSync(join(stubs, 'pg_restore'), PG_RESTORE_STUB);
    chmodSync(join(stubs, 'pg_dump'), 0o755);
    chmodSync(join(stubs, 'pg_restore'), 0o755);
  });
  afterAll(() => {
    databases.dropAll();
    rmSync(root, { recursive: true, force: true });
  });

  function scriptEnv(db: TestDatabase, extra: Record<string, string> = {}) {
    return {
      ...process.env,
      ...db.env,
      PG_DUMP: join(stubs, 'pg_dump'),
      PG_RESTORE: join(stubs, 'pg_restore'),
      TMPDIR: tmp,
      ...extra,
    };
  }

  function backup(
    db: TestDatabase,
    options: { source?: string; env?: Record<string, string> } = {},
  ) {
    const dir = join(root, `backups-${counter++}`);
    const source = join(dir, '..', `source-${counter}.sql`);
    writeFileSync(source, options.source ?? emulatedDump(db));
    const result = spawnSync(
      'bash',
      [join(SCRIPTS, 'backup-database.sh'), '--output-dir', dir],
      {
        env: scriptEnv(db, { STUB_DUMP_SOURCE: source, ...options.env }),
        encoding: 'utf8',
      },
    );
    const files = existsSync(dir) ? readdirSync(dir) : [];
    return {
      result,
      dir,
      files,
      archive: join(dir, files.find((f) => f.endsWith('.dump')) ?? ''),
      manifest: join(
        dir,
        files.find((f) => f.endsWith('.manifest.json')) ?? '',
      ),
    };
  }

  function restore(
    db: TestDatabase,
    taken: { archive: string; manifest: string },
    options: { args?: string[]; env?: Record<string, string> } = {},
  ) {
    return spawnSync(
      'bash',
      [
        join(SCRIPTS, 'restore-database.sh'),
        ...(options.args ?? [
          '--archive',
          taken.archive,
          '--manifest',
          taken.manifest,
          '--target-database',
          db.name,
          '--confirm-writers-stopped',
        ]),
      ],
      { env: scriptEnv(db, options.env), encoding: 'utf8' },
    );
  }

  function editManifest(
    path: string,
    change: (manifest: ManifestJson) => void,
  ) {
    const manifest = JSON.parse(readFileSync(path, 'utf8')) as ManifestJson;
    change(manifest);
    writeFileSync(path, JSON.stringify(manifest));
  }

  const ago = (days: number, hours = 0) =>
    new Date(Date.now() - (days * 24 + hours) * 3_600_000).toISOString();

  const userIds = (db: TestDatabase) =>
    db
      .rows<{ id: string }>(`SELECT id FROM users ORDER BY id`)
      .map((r) => r.id);
  const markerIds = (db: TestDatabase) =>
    db
      .rows<{ userId: string }>(
        `SELECT "userId" FROM account_deletions ORDER BY "userId"`,
      )
      .map((r) => r.userId);

  function seededDatabase() {
    const db = databases.fresh();
    insertUser(db, 'user-a');
    insertUser(db, 'user-b');
    insertUser(db, 'user-c');
    return db;
  }

  describe('backup script', () => {
    it('writes a private archive and a manifest taken before the snapshot', () => {
      const db = seededDatabase();
      const before = Date.now();

      const taken = backup(db);

      expect(taken.result.status).toBe(0);
      expect(taken.files.filter((f) => !f.startsWith('.')).sort()).toEqual([
        expect.stringMatching(/\.dump$/),
        expect.stringMatching(/\.manifest\.json$/),
      ]);
      expect(statSync(taken.dir).mode & 0o777).toBe(0o700);
      expect(statSync(taken.manifest).mode & 0o777).toBe(0o600);
      expect(statSync(taken.archive).mode & 0o777).toBe(0o600);
      const manifest = JSON.parse(
        readFileSync(taken.manifest, 'utf8'),
      ) as ManifestJson;
      expect(Date.parse(manifest.backupStartedAt)).toBeGreaterThanOrEqual(
        before - 5000,
      );
      expect(Date.parse(manifest.backupStartedAt)).toBeLessThanOrEqual(
        statSync(taken.archive).mtimeMs,
      );
      expect(manifest.schema.migrations).toEqual(migrationNames());
      expect(JSON.stringify(manifest)).not.toMatch(
        /user-[a-d]|spotify-|access-|refresh-/i,
      );
    });

    it('refuses without deletion coverage and leaves no files behind', () => {
      const db = seededDatabase();
      db.sql('DELETE FROM deletion_ledger_coverage');

      const taken = backup(db);

      expect(taken.result.status).not.toBe(0);
      expect(taken.result.stderr).toContain('coverage is not active');
      expect(taken.files).toEqual([]);
    });

    it('leaves no partial archive when pg_dump fails', () => {
      const db = seededDatabase();

      const taken = backup(db, { env: { STUB_DUMP_EXIT: '1' } });

      expect(taken.result.status).not.toBe(0);
      expect(taken.files).toEqual([]);
    });

    it('rejects an archive pg_restore cannot read', () => {
      const db = seededDatabase();

      const taken = backup(db, { env: { STUB_LIST_EXIT: '1' } });

      expect(taken.result.status).not.toBe(0);
      expect(taken.files).toEqual([]);
    });

    it('refuses while a migration is unfinished', () => {
      const db = seededDatabase();
      db.sql(
        `UPDATE _prisma_migrations SET finished_at = NULL WHERE migration_name = '${migrationNames()[0]}'`,
      );

      expect(backup(db).result.status).not.toBe(0);
    });
  });

  describe('restore', () => {
    it('removes accounts deleted after the backup, quarantines credentials and keeps the ledger', () => {
      const db = seededDatabase();
      const taken = backup(db);
      db.sql(`DELETE FROM users WHERE id = 'user-b'`);
      insertUser(db, 'user-d');

      const result = restore(db, taken);

      expect(result.status).toBe(0);
      expect(userIds(db)).toEqual(['user-a', 'user-c']);
      expect(markerIds(db)).toEqual(['user-b']);
      for (const table of ['playlists', 'seed_usages', 'user_usage_stats']) {
        expect(
          db
            .rows<{ userId: string }>(
              `SELECT "userId" FROM ${table} ORDER BY "userId"`,
            )
            .map((r) => r.userId),
        ).toEqual(['user-a', 'user-c']);
      }
      expect(
        db.rows(`SELECT 1 FROM users WHERE "accessToken" IS NOT NULL OR "refreshToken" IS NOT NULL
                 OR "authorizedAt" IS NOT NULL OR "credentialsRejectedAt" IS NULL`),
      ).toEqual([]);
      expect(
        db.rows(
          `SELECT 1 FROM pg_trigger WHERE tgname = 'users_record_deletion' AND tgenabled = 'O'`,
        ),
      ).toHaveLength(1);
      expect(readdirSync(tmp)).toEqual([]);
      expect(result.stdout).toContain('rotate JWT_SECRET');
    });

    it('keeps a recreated account that has a new internal id', () => {
      const db = databases.fresh();
      insertUser(db, 'old-id', 'spotify-same');
      db.sql(`DELETE FROM users WHERE id = 'old-id'`);
      insertUser(db, 'new-id', 'spotify-same');
      insertUser(db, 'user-a');
      const taken = backup(db);

      expect(restore(db, taken).status).toBe(0);

      expect(userIds(db)).toEqual(['new-id', 'user-a']);
      expect(markerIds(db)).toEqual(['old-id']);
    });

    it('uses the ledger stored in the backup when the live copy already expired', () => {
      const db = seededDatabase();
      insertUser(db, 'ghost');
      db.sql(
        `INSERT INTO account_deletions ("userId", "deletedAt") VALUES ('ghost', timezone('utc', clock_timestamp()) - interval '6 days')`,
      );
      const taken = backup(db);
      db.sql(`DELETE FROM account_deletions WHERE "userId" = 'ghost'`);

      expect(restore(db, taken).status).toBe(0);

      expect(userIds(db)).toEqual(['user-a', 'user-b', 'user-c']);
      expect(markerIds(db)).toEqual(['ghost']);
    });

    it('tolerates a dump that recreates the public schema', () => {
      const db = seededDatabase();
      const taken = backup(db, {
        source: emulatedDump(db).replace(
          'SET search_path TO public;',
          'CREATE SCHEMA public;\nSET search_path TO public;',
        ),
      });
      db.sql(`DELETE FROM users WHERE id = 'user-b'`);

      expect(restore(db, taken).status).toBe(0);
      expect(userIds(db)).toEqual(['user-a', 'user-c']);
    });

    it('is repeatable', () => {
      const db = seededDatabase();
      const taken = backup(db);
      db.sql(`DELETE FROM users WHERE id = 'user-b'`);

      expect(restore(db, taken).status).toBe(0);
      const first = [userIds(db), markerIds(db)];
      expect(restore(db, taken).status).toBe(0);

      expect([userIds(db), markerIds(db)]).toEqual(first);
    });

    it('serializes with a deletion that is still in flight when the restore starts', () => {
      const db = seededDatabase();
      const taken = backup(db);

      const result = restore(db, taken, {
        env: {
          STUB_CONCURRENT_SQL: `BEGIN; DELETE FROM users WHERE id = 'user-a'; SELECT pg_sleep(2); COMMIT`,
        },
      });

      expect(result.status).toBe(0);
      expect(userIds(db)).toEqual(['user-b', 'user-c']);
      expect(markerIds(db)).toEqual(['user-a']);
    });

    it('accepts a backup just inside five days and refuses one just outside', () => {
      const db = seededDatabase();
      db.sql(
        `UPDATE deletion_ledger_coverage SET "startedAt" = timezone('utc', clock_timestamp()) - interval '30 days'`,
      );
      const taken = backup(db);

      editManifest(taken.manifest, (m) => (m.backupStartedAt = ago(5, 1)));
      const outside = restore(db, taken);
      expect(outside.status).not.toBe(0);
      expect(outside.stderr).toContain('older than 5 days');

      editManifest(taken.manifest, (m) => (m.backupStartedAt = ago(4, 23)));
      expect(restore(db, taken).status).toBe(0);
    });

    it('refuses a backup dated in the future', () => {
      const db = seededDatabase();
      const taken = backup(db);
      editManifest(
        taken.manifest,
        (m) =>
          (m.backupStartedAt = new Date(Date.now() + 3_600_000).toISOString()),
      );

      const result = restore(db, taken);

      expect(result.status).not.toBe(0);
      expect(result.stderr).toContain('future');
    });
  });

  describe('restore refusals leave the database untouched', () => {
    type Arrange = (db: TestDatabase, taken: ReturnType<typeof backup>) => void;
    const refusals: [string, Arrange, string][] = [
      [
        'a manifest older than the deletion coverage',
        (_db, t) =>
          editManifest(
            t.manifest,
            (m) =>
              (m.coverage.startedAt = new Date(
                Date.now() + 60_000,
              ).toISOString()),
          ),
        'predates deletion coverage',
      ],
      ['a missing manifest', (_db, t) => rmSync(t.manifest), 'manifest'],
      [
        'a tampered archive',
        (_db, t) =>
          writeFileSync(
            t.archive,
            readFileSync(t.archive, 'utf8').replace('SELECT', 'SELEKT'),
          ),
        'checksum',
      ],
      [
        'an archive coverage that differs from its manifest',
        (_db, t) =>
          editManifest(
            t.manifest,
            (m) => (m.coverage.startedAt = '2001-01-01T00:00:00.000Z'),
          ),
        'coverage does not match',
      ],
      [
        'a schema newer than the checkout',
        (_db, t) =>
          editManifest(
            t.manifest,
            (m) =>
              (m.schema.migrations = [
                ...m.schema.migrations,
                '20991231000000_future',
              ]),
          ),
        'not a prefix',
      ],
      [
        'a backup whose ledger lineage is not this database',
        (db) =>
          db.sql(
            `UPDATE deletion_ledger_coverage SET "lineageId" = gen_random_uuid()`,
          ),
        'different deletion ledger',
      ],
      [
        'a live ledger that began after the backup',
        (db) =>
          db.sql(
            `UPDATE deletion_ledger_coverage SET "startedAt" = timezone('utc', clock_timestamp()) + interval '1 hour'`,
          ),
        'began recording after',
      ],
      [
        'a missing live ledger',
        (db) => db.sql('DROP TABLE account_deletions'),
        'ledger is missing',
      ],
      [
        'a missing coverage record',
        (db) => db.sql('DELETE FROM deletion_ledger_coverage'),
        'no coverage record',
      ],
      [
        'a disabled deletion trigger',
        (db) =>
          db.sql('ALTER TABLE users DISABLE TRIGGER users_record_deletion'),
        'trigger is missing or disabled',
      ],
      [
        'a live schema behind the backup',
        (db) =>
          db.sql(
            `DELETE FROM _prisma_migrations WHERE migration_name = '${migrationNames().at(-1)}'`,
          ),
        'not a prefix of the live schema',
      ],
      [
        'a migration still running live',
        (db) =>
          db.sql(
            `UPDATE _prisma_migrations SET finished_at = NULL WHERE migration_name = '${migrationNames().at(-1)}'`,
          ),
        'unfinished',
      ],
    ];

    it.each(refusals)('%s', (_name, arrange, message) => {
      const db = seededDatabase();
      const taken = backup(db);
      arrange(db, taken);
      const snapshot = JSON.stringify(snapshotOrTables(db));

      const result = restore(db, taken);

      expect(result.status).not.toBe(0);
      expect(result.stderr).toContain(message);
      expect(result.stderr).toContain('The database was not modified');
      expect(JSON.stringify(snapshotOrTables(db))).toBe(snapshot);
      expect(readdirSync(tmp)).toEqual([]);
    });

    function snapshotOrTables(db: TestDatabase) {
      return db
        .rows(
          `SELECT table_name FROM information_schema.tables WHERE table_schema = 'public' ORDER BY table_name`,
        )
        .concat(
          db.rows(`SELECT id, "accessToken" FROM users ORDER BY id`),
          db.rows(`SELECT * FROM _prisma_migrations ORDER BY migration_name`),
        );
    }

    it('an archive whose schema differs from its manifest', () => {
      const db = seededDatabase();
      const withoutMigrationRow = emulatedDump(db)
        .split('\n')
        .filter(
          (line) => !line.includes('20260927043527_drop_missing_on_spotify'),
        )
        .join('\n');
      const taken = backup(db, { source: withoutMigrationRow });
      const snapshot = JSON.stringify(snapshotOrTables(db));

      const result = restore(db, taken);

      expect(result.status).not.toBe(0);
      expect(result.stderr).toContain('archive schema does not match');
      expect(JSON.stringify(snapshotOrTables(db))).toBe(snapshot);
    });

    it('refuses while another session is connected', () => {
      const db = seededDatabase();
      const taken = backup(db);
      const idle = spawn('psql', ['-X', '-q', '-c', 'SELECT pg_sleep(30)'], {
        env: { ...process.env, ...db.env },
        stdio: 'ignore',
      });
      execFileSync('sleep', ['1']);

      const result = restore(db, taken);
      idle.kill();

      expect(result.status).not.toBe(0);
      expect(result.stderr).toContain('other sessions are connected');
      expect(userIds(db)).toEqual(['user-a', 'user-b', 'user-c']);
    });

    it.each([
      [
        'a missing confirmation',
        (t: Taken, db: TestDatabase) => [
          '--archive',
          t.archive,
          '--manifest',
          t.manifest,
          '--target-database',
          db.name,
        ],
        '--confirm-writers-stopped',
      ],
      [
        'a missing target',
        (t: Taken) => [
          '--archive',
          t.archive,
          '--manifest',
          t.manifest,
          '--confirm-writers-stopped',
        ],
        '--target-database is required',
      ],
      [
        'a different target than the connection',
        (t: Taken) => [
          '--archive',
          t.archive,
          '--manifest',
          t.manifest,
          '--target-database',
          'other',
          '--confirm-writers-stopped',
        ],
        'PGDATABASE does not match',
      ],
    ])('%s', (_name, args, message) => {
      const db = seededDatabase();
      const taken = backup(db);

      const result = restore(db, taken, { args: args(taken, db) });

      expect(result.status).not.toBe(0);
      expect(result.stderr).toContain(message);
      expect(userIds(db)).toEqual(['user-a', 'user-b', 'user-c']);
    });
  });

  describe('restore never commits a partial result', () => {
    const cases: [
      string,
      Record<string, string>,
      string | undefined,
      string,
    ][] = [
      [
        'pg_restore fails',
        { STUB_RESTORE_MODE: 'fail' },
        undefined,
        'could not produce the SQL',
      ],
      [
        'pg_restore output is truncated',
        { STUB_RESTORE_MODE: 'truncated' },
        undefined,
        'incomplete',
      ],
      [
        'the SQL fails after the schema was dropped',
        {},
        'SELECT 1/0;',
        'rolled back',
      ],
    ];

    it.each(cases)('when %s', (_name, env, failingSql, message) => {
      const db = seededDatabase();
      const taken = backup(
        db,
        failingSql ? { source: emulatedDump(db, failingSql) } : {},
      );
      db.sql(`DELETE FROM users WHERE id = 'user-b'`);
      const before = JSON.stringify(db.snapshot());

      const result = restore(db, taken, { env });

      expect(result.status).not.toBe(0);
      expect(result.stderr).toContain(message);
      expect(JSON.stringify(db.snapshot())).toBe(before);
      expect(readdirSync(tmp)).toEqual([]);
    });
  });
});
