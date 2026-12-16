import assert from 'node:assert/strict';
import { spawnSync } from 'node:child_process';
import { mkdtempSync, mkdirSync, readFileSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { describe, test } from 'node:test';
import { fileURLToPath } from 'node:url';
import { rewriteLcov } from './prepare-codecov-lcov.mjs';

const script = fileURLToPath(new URL('./prepare-codecov-lcov.mjs', import.meta.url));

describe('rewriteLcov', () => {
  test('prefixes a workspace-relative path and leaves the record intact', () => {
    const rewritten = rewriteLcov('TN:\nSF:src/app.ts\nDA:1,1\nend_of_record\n', 'apps/api');

    assert.equal(rewritten, 'TN:\nSF:apps/api/src/app.ts\nDA:1,1\nend_of_record\n');
  });

  test('keeps a path that is already relative to the repository', () => {
    const rewritten = rewriteLcov('SF:apps/web/src/App.tsx\nend_of_record\n', 'apps/web/');

    assert.equal(rewritten, 'SF:apps/web/src/App.tsx\nend_of_record\n');
  });

  test('strips a runner-absolute path down to the repository', () => {
    const raw =
      'SF:/home/runner/work/melofuse/melofuse/apps/ai/app/main.py\nend_of_record\n';

    assert.equal(
      rewriteLcov(raw, 'apps/ai'),
      'SF:apps/ai/app/main.py\nend_of_record\n',
    );
  });

  test('rejects a path that escapes the workspace', () => {
    assert.throws(
      () => rewriteLcov('SF:../web/src/App.tsx\nend_of_record\n', 'apps/api'),
      /not a repository path/,
    );
  });

  test('rejects an absolute path outside the workspace', () => {
    assert.throws(
      () => rewriteLcov('SF:/opt/hostedtoolcache/src/app.ts\nend_of_record\n', 'apps/api'),
      /outside apps\/api/,
    );
  });

  test('rejects a report without source files', () => {
    assert.throws(() => rewriteLcov('TN:\nend_of_record\n', 'packages/contracts'), /no source files/);
  });
});

describe('CLI', () => {
  test('writes a repository-relative report and leaves the source untouched', () => {
    const dir = mkdtempSync(join(tmpdir(), 'codecov-lcov-'));
    const root = join(dir, 'repo');
    mkdirSync(join(root, 'packages/contracts/src'), { recursive: true });
    writeFileSync(join(root, 'packages/contracts/src/index.ts'), 'export {}\n');
    const source = join(dir, 'lcov.info');
    const original = 'SF:src/index.ts\nDA:1,1\nend_of_record\n';
    writeFileSync(source, original);
    const dest = join(dir, 'out.lcov');

    const result = spawnSync(
      process.execPath,
      [script, source, 'packages/contracts', dest],
      { cwd: root, encoding: 'utf8' },
    );

    assert.equal(result.status, 0, result.stderr);
    assert.equal(readFileSync(dest, 'utf8'), 'SF:packages/contracts/src/index.ts\nDA:1,1\nend_of_record\n');
    assert.equal(readFileSync(source, 'utf8'), original);
  });

  test('fails when the rewritten path is not in the repository', () => {
    const dir = mkdtempSync(join(tmpdir(), 'codecov-lcov-'));
    const source = join(dir, 'lcov.info');
    writeFileSync(source, 'SF:src/missing.ts\nend_of_record\n');

    const result = spawnSync(
      process.execPath,
      [script, source, 'apps/web', join(dir, 'out.lcov')],
      { cwd: dir, encoding: 'utf8' },
    );

    assert.equal(result.status, 1);
    assert.match(result.stderr, /apps\/web\/src\/missing\.ts/);
  });

  test('exits when an argument is missing', () => {
    const result = spawnSync(process.execPath, [script], { encoding: 'utf8' });

    assert.equal(result.status, 1);
    assert.match(result.stderr, /usage:/);
  });
});
