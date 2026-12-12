#!/usr/bin/env node
import { createHash } from 'node:crypto';
import { createReadStream, readdirSync, readFileSync, statSync, writeFileSync } from 'node:fs';

const FORMAT_VERSION = 1;
const LEDGER_MIGRATION = '20261214000000_account_deletion_ledger';
const MAX_MANIFEST_BYTES = 64 * 1024;
const TIMESTAMP = /^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}:\d{2}\.\d{3}Z$/;
const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/;
const MIGRATION = /^\d{14}_[a-z0-9_]+$/;
const SHA256 = /^[0-9a-f]{64}$/;

class Refusal extends Error {}

function refuse(message) {
  throw new Refusal(message);
}

function exactKeys(value, keys, where) {
  if (typeof value !== 'object' || value === null || Array.isArray(value)) {
    refuse(`${where} must be an object`);
  }
  const actual = Object.keys(value).sort().join(',');
  if (actual !== [...keys].sort().join(',')) {
    refuse(`${where} must contain exactly: ${keys.join(', ')}`);
  }
}

function timestamp(value, where) {
  if (typeof value !== 'string' || !TIMESTAMP.test(value) || Number.isNaN(Date.parse(value))) {
    refuse(`${where} must be a UTC timestamp with milliseconds`);
  }
  return value;
}

function migrationList(value, where) {
  if (!Array.isArray(value) || value.length === 0) {
    refuse(`${where} must be a non-empty list`);
  }
  value.forEach((name, index) => {
    if (typeof name !== 'string' || !MIGRATION.test(name)) {
      refuse(`${where} holds an invalid migration name`);
    }
    if (index > 0 && value[index - 1] >= name) {
      refuse(`${where} must be unique and sorted`);
    }
  });
  return value;
}

function facts(input) {
  exactKeys(input, ['backupStartedAt', 'lineageId', 'coverageStartedAt', 'migrations'], 'facts');
  if (typeof input.lineageId !== 'string' || !UUID.test(input.lineageId)) {
    refuse('lineageId must be a UUID');
  }
  return {
    backupStartedAt: timestamp(input.backupStartedAt, 'backupStartedAt'),
    lineageId: input.lineageId,
    coverageStartedAt: timestamp(input.coverageStartedAt, 'coverageStartedAt'),
    migrations: migrationList(input.migrations, 'migrations'),
  };
}

async function digest(path) {
  const hash = createHash('sha256');
  let bytes = 0;
  for await (const chunk of createReadStream(path)) {
    hash.update(chunk);
    bytes += chunk.length;
  }
  return { sha256: hash.digest('hex'), bytes };
}

function manifestOf(input, archive) {
  const { backupStartedAt, lineageId, coverageStartedAt, migrations } = facts(input);
  return {
    formatVersion: FORMAT_VERSION,
    backupStartedAt,
    archive,
    schema: { migrations },
    coverage: { lineageId, startedAt: coverageStartedAt },
  };
}

function readManifest(path) {
  let size;
  try {
    size = statSync(path).size;
  } catch {
    refuse('the manifest is missing or unreadable');
  }
  if (size > MAX_MANIFEST_BYTES) {
    refuse('the manifest is too large');
  }
  let manifest;
  try {
    manifest = JSON.parse(readFileSync(path, 'utf8'));
  } catch {
    refuse('the manifest is not valid JSON');
  }
  exactKeys(manifest, ['formatVersion', 'backupStartedAt', 'archive', 'schema', 'coverage'], 'manifest');
  if (manifest.formatVersion !== FORMAT_VERSION) {
    refuse(`unsupported manifest format version (expected ${FORMAT_VERSION})`);
  }
  exactKeys(manifest.archive, ['fileName', 'sha256', 'bytes'], 'manifest.archive');
  exactKeys(manifest.schema, ['migrations'], 'manifest.schema');
  exactKeys(manifest.coverage, ['lineageId', 'startedAt'], 'manifest.coverage');
  if (typeof manifest.archive.fileName !== 'string' || !SHA256.test(manifest.archive.sha256 ?? '')) {
    refuse('manifest.archive is malformed');
  }
  if (!Number.isSafeInteger(manifest.archive.bytes) || manifest.archive.bytes <= 0) {
    refuse('manifest.archive.bytes is malformed');
  }
  facts({
    backupStartedAt: manifest.backupStartedAt,
    lineageId: manifest.coverage.lineageId,
    coverageStartedAt: manifest.coverage.startedAt,
    migrations: manifest.schema.migrations,
  });
  return manifest;
}

function repositoryMigrations(directory) {
  let names;
  try {
    names = readdirSync(directory).filter((name) => MIGRATION.test(name)).sort();
  } catch {
    refuse('the migrations directory is unreadable');
  }
  if (names.length === 0) {
    refuse('the migrations directory holds no migrations');
  }
  return names;
}

async function create({ archive, out }) {
  const input = JSON.parse(readFileSync(0, 'utf8'));
  const { sha256, bytes } = await digest(archive);
  if (bytes === 0) {
    refuse('the archive is empty');
  }
  const manifest = manifestOf(input, { fileName: archive.split('/').pop(), sha256, bytes });
  writeFileSync(out, `${JSON.stringify(manifest, null, 2)}\n`, { mode: 0o600, flag: 'wx' });
}

async function verify({ manifest: manifestPath, archive, migrationsDir }) {
  const manifest = readManifest(manifestPath);
  let archiveSize;
  try {
    archiveSize = statSync(archive).size;
  } catch {
    refuse('the archive is missing or unreadable');
  }
  if (archiveSize !== manifest.archive.bytes) {
    refuse('the archive size does not match the manifest');
  }
  if ((await digest(archive)).sha256 !== manifest.archive.sha256) {
    refuse('the archive checksum does not match the manifest');
  }
  if (manifest.coverage.startedAt > manifest.backupStartedAt) {
    refuse('the backup predates deletion coverage');
  }
  const backup = manifest.schema.migrations;
  const repository = repositoryMigrations(migrationsDir);
  if (backup.some((name, index) => repository[index] !== name)) {
    refuse('the backup schema is not a prefix of this checkout migrations: use the matching release');
  }
  if (!backup.includes(LEDGER_MIGRATION)) {
    refuse('the backup schema predates the deletion ledger');
  }
  const pending = repository.slice(backup.length);
  process.stdout.write(
    [
      `backup_started_at=${manifest.backupStartedAt}`,
      `lineage_id=${manifest.coverage.lineageId}`,
      `coverage_started_at=${manifest.coverage.startedAt}`,
      `migrations=${backup.join(',')}`,
      `pending_migrations=${pending.join(',')}`,
    ].join('\n') + '\n',
  );
}

function options(argv) {
  const result = {};
  for (let index = 0; index < argv.length; index += 2) {
    const key = argv[index]?.replace(/^--/, '').replace(/-(\w)/g, (_, c) => c.toUpperCase());
    if (!key || argv[index + 1] === undefined) {
      refuse('malformed arguments');
    }
    result[key] = argv[index + 1];
  }
  return result;
}

const [command, ...rest] = process.argv.slice(2);
try {
  const args = options(rest);
  if (command === 'create' && args.archive && args.out) {
    await create(args);
  } else if (command === 'verify' && args.manifest && args.archive && args.migrationsDir) {
    await verify(args);
  } else {
    refuse('usage: create --archive FILE --out FILE < facts.json | verify --manifest FILE --archive FILE --migrations-dir DIR');
  }
} catch (error) {
  process.stderr.write(`${error instanceof Refusal ? error.message : 'unexpected failure while handling the manifest'}\n`);
  process.exit(1);
}
