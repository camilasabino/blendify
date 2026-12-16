import { spawnSync } from 'node:child_process';
import {
  mkdirSync,
  mkdtempSync,
  readFileSync,
  rmSync,
  statSync,
  writeFileSync,
} from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { ACCOUNT_DELETION_RETENTION_DAYS } from '@/domain/repositories/account-deletion-ledger.port';
import { LEDGER_MIGRATION } from './postgres-database.testing';

const SCRIPTS = join(__dirname, '../../../scripts/backup');
const TOOL = join(SCRIPTS, 'backup-manifest.mjs');
const MIGRATIONS = [
  '20260731211000_init',
  LEDGER_MIGRATION,
  '20261215000000_future_change',
];
const FACTS = {
  backupStartedAt: '2026-12-14T12:00:00.000Z',
  lineageId: '4e27cd3b-11d5-45be-8056-e22e9bfeef70',
  coverageStartedAt: '2026-12-14T09:00:00.000Z',
  migrations: [MIGRATIONS[0], MIGRATIONS[1]],
};

interface ManifestJson {
  backupStartedAt: string;
  schema: { migrations: string[] };
  coverage?: { lineageId: string; startedAt: string };
  archive: { sha256: string };
  [key: string]: unknown;
}

describe('backup manifest', () => {
  let dir: string;
  let archive: string;
  let manifest: string;
  let migrations: string;

  const run = (args: string[], input?: string) =>
    spawnSync(process.execPath, [TOOL, ...args], { input, encoding: 'utf8' });
  const create = (facts: unknown = FACTS) =>
    run(
      ['create', '--archive', archive, '--out', manifest],
      JSON.stringify(facts),
    );
  const verify = () =>
    run([
      'verify',
      '--manifest',
      manifest,
      '--archive',
      archive,
      '--migrations-dir',
      migrations,
    ]);
  const edit = (change: (value: ManifestJson) => void) => {
    const value = JSON.parse(readFileSync(manifest, 'utf8')) as ManifestJson;
    change(value);
    writeFileSync(manifest, JSON.stringify(value));
  };

  beforeEach(() => {
    dir = mkdtempSync(join(tmpdir(), 'melofuse-manifest-'));
    archive = join(dir, 'a.dump');
    manifest = join(dir, 'a.manifest.json');
    migrations = join(dir, 'migrations');
    writeFileSync(archive, 'synthetic archive bytes');
    mkdirSync(migrations);
    MIGRATIONS.forEach((name) => mkdirSync(join(migrations, name)));
  });
  afterEach(() => rmSync(dir, { recursive: true, force: true }));

  it('writes a private manifest that verifies against its archive', () => {
    expect(create().status).toBe(0);
    expect(statSync(manifest).mode & 0o777).toBe(0o600);
    const written = JSON.parse(readFileSync(manifest, 'utf8')) as ManifestJson;
    expect(Object.keys(written).sort()).toEqual([
      'archive',
      'backupStartedAt',
      'coverage',
      'formatVersion',
      'schema',
    ]);
    expect(written.archive.sha256).toMatch(/^[0-9a-f]{64}$/);

    const result = verify();
    expect(result.status).toBe(0);
    expect(result.stdout).toContain(`lineage_id=${FACTS.lineageId}`);
    expect(result.stdout).toContain(`pending_migrations=${MIGRATIONS[2]}`);
  });

  it('refuses to overwrite an existing manifest', () => {
    expect(create().status).toBe(0);
    expect(create().status).toBe(1);
  });

  describe('rejects', () => {
    beforeEach(() => expect(create().status).toBe(0));

    it('a missing manifest', () => {
      rmSync(manifest);
      expect(verify().stderr).toContain('missing or unreadable');
    });

    it('a manifest that is not JSON', () => {
      writeFileSync(manifest, '{not json');
      expect(verify().stderr).toContain('not valid JSON');
    });

    it('an unknown format version', () => {
      edit((m) => (m.formatVersion = 2));
      expect(verify().stderr).toContain('format version');
    });

    it('unexpected or missing fields', () => {
      edit((m) => (m.extra = true));
      expect(verify().status).toBe(1);
      edit((m) => {
        delete m.extra;
        delete m.coverage;
      });
      expect(verify().status).toBe(1);
    });

    it('an archive that changed after the manifest was written', () => {
      writeFileSync(archive, 'synthetic archive bytez');
      expect(verify().stderr).toContain('checksum');
    });

    it('an archive of a different size', () => {
      writeFileSync(archive, 'short');
      expect(verify().stderr).toContain('size');
    });

    it('a missing archive', () => {
      rmSync(archive);
      expect(verify().stderr).toContain('archive is missing');
    });

    it('a backup that predates deletion coverage', () => {
      edit((m) => (m.coverage!.startedAt = '2026-12-14T12:00:00.001Z'));
      expect(verify().stderr).toContain('predates deletion coverage');
    });

    it('malformed timestamps and lineage ids', () => {
      edit((m) => (m.backupStartedAt = '2026-12-14 12:00:00'));
      expect(verify().stderr).toContain('UTC timestamp');
      edit((m) => {
        m.backupStartedAt = FACTS.backupStartedAt;
        m.coverage!.lineageId = 'not-a-uuid';
      });
      expect(verify().stderr).toContain('UUID');
    });

    it('a schema that is not a prefix of this checkout', () => {
      edit(
        (m) => (m.schema.migrations = [MIGRATIONS[0], '20261214999999_other']),
      );
      expect(verify().stderr).toContain('not a prefix');
    });

    it('a schema newer than this checkout', () => {
      edit(
        (m) =>
          (m.schema.migrations = [
            ...m.schema.migrations,
            '20270101000000_unknown',
          ]),
      );
      expect(verify().stderr).toContain('not a prefix');
    });

    it('a schema that predates the deletion ledger', () => {
      edit((m) => (m.schema.migrations = [MIGRATIONS[0]]));
      expect(verify().stderr).toContain('predates the deletion ledger');
    });

    it('unsorted migration lists', () => {
      edit((m) => (m.schema.migrations = [MIGRATIONS[1], MIGRATIONS[0]]));
      expect(verify().stderr).toContain('sorted');
    });
  });
});

describe('backup retention invariants', () => {
  it('keeps ledger markers longer than the oldest restorable backup', () => {
    const restore = readFileSync(join(SCRIPTS, 'restore-database.sh'), 'utf8');
    const days = Number(/^MAX_BACKUP_AGE_DAYS=(\d+)$/m.exec(restore)?.[1]);

    expect(days).toBe(5);
    expect(ACCOUNT_DELETION_RETENTION_DAYS).toBeGreaterThan(days);
  });

  it.each(['backup-database.sh', 'restore-database.sh'])(
    'never puts credentials in %s arguments or output',
    (name) => {
      const script = readFileSync(join(SCRIPTS, name), 'utf8');

      expect(script).not.toMatch(/PGPASSWORD=|--password|postgres(ql)?:\/\//);
      expect(script).not.toMatch(/\bset -x\b|--dbname=postgres/);
    },
  );
});
