import { spawn } from 'node:child_process';
import { cpSync, mkdtempSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { PrismaAccountDeletionLedgerRepository } from './prisma-account-deletion-ledger.repository';
import {
  insertUser,
  LEDGER_MIGRATION,
  migrationNames,
  migrationSql,
  MIGRATIONS_DIR,
  PRISMA_DIR,
  requirePostgresForTests,
  testDatabaseUrl,
  TestDatabases,
  type TestDatabase,
} from './postgres-database.testing';
import type { PrismaService } from './prisma.service';
import { waitUntil } from '@/wait-until.testing';

const describeWithPostgres = requirePostgresForTests()
  ? describe
  : describe.skip;

describeWithPostgres('Account deletion ledger against Postgres', () => {
  const databases = new TestDatabases(testDatabaseUrl!);
  const scratch: string[] = [];

  beforeAll(() => databases.prepare());
  afterAll(() => {
    databases.dropAll();
    scratch.forEach((path) => rmSync(path, { recursive: true, force: true }));
  });

  const markers = (db: TestDatabase) =>
    db.rows<{ userId: string }>(
      `SELECT "userId" FROM account_deletions ORDER BY "userId"`,
    );

  const ACTIVATION_LOCKED = 'activation-holds-lock';
  const LOCK_TEST_TIMEOUT_MS = 60_000;
  const SIGNAL_TIMEOUT_MS = 20_000;

  function holdTransactionOpen(db: TestDatabase, statements: string[]) {
    const session = spawn(
      'psql',
      ['-X', '-q', '-A', '-t', '-v', 'ON_ERROR_STOP=1'],
      {
        env: { ...process.env, ...db.env },
        stdio: ['pipe', 'pipe', 'inherit'],
      },
    );
    let output = '';
    const listeners = new Set<() => void>();
    session.stdout.on('data', (chunk: Buffer) => {
      output += chunk.toString();
      listeners.forEach((listener) => listener());
    });
    const exited = new Promise<void>((resolve, reject) =>
      session.on('exit', (code) =>
        code === 0
          ? resolve()
          : reject(new Error(`psql session exited with ${code}`)),
      ),
    );
    exited.catch(() => undefined);
    session.stdin.write(`${statements.join(';\n')};\n`);

    return {
      exited,
      signalled: (signal: string) =>
        new Promise<void>((resolve, reject) => {
          const timer = setTimeout(
            () => reject(new Error(`psql never printed "${signal}"`)),
            SIGNAL_TIMEOUT_MS,
          );
          const check = () => {
            if (output.includes(signal)) {
              clearTimeout(timer);
              listeners.delete(check);
              resolve();
            }
          };
          listeners.add(check);
          exited.catch((error: unknown) => {
            clearTimeout(timer);
            reject(error instanceof Error ? error : new Error(String(error)));
          });
          check();
        }),
      commit: () => session.stdin.end('COMMIT;\n'),
      close: () => {
        session.stdin.destroy();
        session.kill();
      },
    };
  }

  function hasSessionWaitingOnLock(
    db: TestDatabase,
    queryFragment: string,
  ): boolean {
    return (
      db.rows(
        `SELECT 1 FROM pg_stat_activity
         WHERE datname = current_database()
           AND wait_event_type = 'Lock'
           AND query LIKE '%${queryFragment}%'`,
      ).length > 0
    );
  }

  describe('trigger', () => {
    let db: TestDatabase;
    beforeEach(() => {
      db = databases.fresh();
      insertUser(db, 'user-a');
      insertUser(db, 'user-b');
    });

    it('records the deletion with the cascade and keeps nothing but the internal id', async () => {
      const prisma = db.client();
      await prisma.user.deleteMany({ where: { id: 'user-a' } });
      await prisma.$disconnect();

      expect(markers(db)).toEqual([{ userId: 'user-a' }]);
      expect(
        db.rows(`SELECT column_name FROM information_schema.columns
                 WHERE table_name = 'account_deletions' ORDER BY column_name`),
      ).toEqual([{ column_name: 'deletedAt' }, { column_name: 'userId' }]);
      for (const table of ['playlists', 'seed_usages', 'user_usage_stats']) {
        expect(
          db.rows(`SELECT 1 FROM ${table} WHERE "userId" = 'user-a'`),
        ).toEqual([]);
        expect(
          db.rows(`SELECT 1 FROM ${table} WHERE "userId" = 'user-b'`),
        ).toHaveLength(1);
      }
    });

    it('stamps the marker with the database clock in UTC', () => {
      db.sql(
        `SET TIME ZONE 'Asia/Tokyo'; DELETE FROM users WHERE id = 'user-a'`,
      );

      const [age] = db.rows<{ seconds: number }>(
        `SELECT abs(extract(epoch FROM timezone('utc', clock_timestamp()) - "deletedAt"))::float AS seconds
         FROM account_deletions`,
      );
      expect(age.seconds).toBeLessThan(30);
    });

    it('rolls the marker back with the deletion', async () => {
      const prisma = db.client();
      await expect(
        prisma.$transaction(async (tx) => {
          await tx.user.deleteMany({ where: { id: 'user-a' } });
          throw new Error('abort');
        }),
      ).rejects.toThrow('abort');
      await prisma.$disconnect();

      expect(markers(db)).toEqual([]);
      expect(db.rows(`SELECT 1 FROM users WHERE id = 'user-a'`)).toHaveLength(
        1,
      );
    });

    it('also covers manual SQL deletions', () => {
      db.sql(`DELETE FROM users WHERE "spotifyId" = 'spotify-user-b'`);

      expect(markers(db)).toEqual([{ userId: 'user-b' }]);
    });

    it('is safe under repeated and concurrent deletion of the same account', async () => {
      const clients = [db.client(), db.client(), db.client()];
      const results = await Promise.all(
        clients.map((prisma) =>
          prisma.user.deleteMany({ where: { id: 'user-a' } }),
        ),
      );
      await Promise.all(
        clients.map((prisma) =>
          prisma.user.deleteMany({ where: { id: 'user-a' } }),
        ),
      );
      await Promise.all(clients.map((prisma) => prisma.$disconnect()));

      expect(results.reduce((sum, result) => sum + result.count, 0)).toBe(1);
      expect(markers(db)).toEqual([{ userId: 'user-a' }]);
    });

    it('does not block a legitimate re-registration with a new account id', () => {
      db.sql(`DELETE FROM users WHERE id = 'user-a'`);
      insertUser(db, 'user-a-again', 'spotify-user-a');

      expect(
        db.rows(`SELECT 1 FROM users WHERE "spotifyId" = 'spotify-user-a'`),
      ).toHaveLength(1);
      expect(markers(db)).toEqual([{ userId: 'user-a' }]);
    });

    it('rejects TRUNCATE of users unless a maintenance procedure opts in', () => {
      expect(() => db.sql('TRUNCATE users CASCADE')).toThrow();
      expect(db.rows(`SELECT 1 FROM users`)).toHaveLength(2);
      expect(() =>
        db.sql(
          `BEGIN; SET LOCAL blendify.allow_users_truncate = 'on'; TRUNCATE users CASCADE; ROLLBACK`,
        ),
      ).toThrow();
      expect(() =>
        db.sql(
          `BEGIN; SET LOCAL melofuse.allow_users_truncate = 'off'; TRUNCATE users CASCADE; ROLLBACK`,
        ),
      ).toThrow();
      expect(() =>
        db.sql(
          `BEGIN; SET LOCAL melofuse.allow_users_truncate = 'on'; TRUNCATE users CASCADE; ROLLBACK`,
        ),
      ).not.toThrow();
      expect(db.rows(`SELECT 1 FROM users`)).toHaveLength(2);
    });

    it('holds a single coverage record', () => {
      const [coverage] = db.rows<{ lineageId: string; ok: boolean }>(
        `SELECT "lineageId"::text AS "lineageId", "startedAt" <= timezone('utc', clock_timestamp()) AS ok
         FROM deletion_ledger_coverage`,
      );
      expect(coverage.lineageId).toMatch(/^[0-9a-f-]{36}$/);
      expect(coverage.ok).toBe(true);
      expect(() =>
        db.sql(
          `INSERT INTO deletion_ledger_coverage VALUES (2, gen_random_uuid(), now())`,
        ),
      ).toThrow();
    });
  });

  describe('activation while the previous release serves', () => {
    function databaseBeforeLedger() {
      const copy = mkdtempSync(join(tmpdir(), 'melofuse-prelude-'));
      scratch.push(copy);
      cpSync(join(PRISMA_DIR, 'schema.prisma'), join(copy, 'schema.prisma'));
      cpSync(
        join(MIGRATIONS_DIR, 'migration_lock.toml'),
        join(copy, 'migrations/migration_lock.toml'),
      );
      for (const name of migrationNames().filter((n) => n < LEDGER_MIGRATION)) {
        cpSync(join(MIGRATIONS_DIR, name), join(copy, 'migrations', name), {
          recursive: true,
        });
      }
      const db = databases.empty('activation');
      databases.migrate(db.name, copy);
      return db;
    }

    it(
      'makes a concurrent deletion wait for the migration and then records it',
      async () => {
        const db = databaseBeforeLedger();
        insertUser(db, 'before');
        insertUser(db, 'during');
        db.sql(`DELETE FROM users WHERE id = 'before'`);

        const activation = holdTransactionOpen(db, [
          'BEGIN',
          migrationSql(LEDGER_MIGRATION),
          `SELECT '${ACTIVATION_LOCKED}'`,
        ]);
        const prisma = db.client();
        try {
          await activation.signalled(ACTIVATION_LOCKED);

          let deletionDone = false;
          const deletion = prisma.user
            .deleteMany({ where: { id: 'during' } })
            .then(() => {
              deletionDone = true;
            });
          await waitUntil(
            () => hasSessionWaitingOnLock(db, 'DELETE FROM "public"."users"'),
            'the concurrent deletion to queue behind the activation lock',
            SIGNAL_TIMEOUT_MS,
          );
          expect(deletionDone).toBe(false);

          activation.commit();
          await activation.exited;
          await deletion;
        } finally {
          activation.close();
          await prisma.$disconnect();
        }

        expect(markers(db)).toEqual([{ userId: 'during' }]);
        const [coverage] = db.rows<{ covered: boolean }>(
          `SELECT c."startedAt" <= d."deletedAt" AS covered
         FROM deletion_ledger_coverage c, account_deletions d`,
        );
        expect(coverage.covered).toBe(true);
      },
      LOCK_TEST_TIMEOUT_MS,
    );
  });

  describe('retention', () => {
    it('expires markers only after seven days, by the database clock', async () => {
      const db = databases.fresh();
      db.sql(`INSERT INTO account_deletions ("userId", "deletedAt") VALUES
        ('fresh', timezone('utc', clock_timestamp())),
        ('inside', timezone('utc', clock_timestamp()) - interval '6 days 23 hours 59 minutes'),
        ('boundary-kept', timezone('utc', clock_timestamp()) - interval '7 days' + interval '30 seconds'),
        ('boundary-expired', timezone('utc', clock_timestamp()) - interval '7 days' - interval '30 seconds'),
        ('old', timezone('utc', clock_timestamp()) - interval '30 days'),
        ('future', timezone('utc', clock_timestamp()) + interval '2 days')`);
      const prisma = db.client();

      const purged = await new PrismaAccountDeletionLedgerRepository(
        prisma as unknown as PrismaService,
      ).purgeOlderThan(7);
      await prisma.$disconnect();

      expect(purged).toBe(2);
      expect(markers(db).map((row) => row.userId)).toEqual([
        'boundary-kept',
        'fresh',
        'future',
        'inside',
      ]);
    });

    it('never removes a marker an eligible five-day-old backup still needs', async () => {
      const db = databases.fresh();
      db.sql(`INSERT INTO account_deletions ("userId", "deletedAt")
        VALUES ('after-backup', timezone('utc', clock_timestamp()) - interval '5 days')`);
      const prisma = db.client();

      await new PrismaAccountDeletionLedgerRepository(
        prisma as unknown as PrismaService,
      ).purgeOlderThan(7);
      await prisma.$disconnect();

      expect(markers(db)).toEqual([{ userId: 'after-backup' }]);
    });
  });
});
