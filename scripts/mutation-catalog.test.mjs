import assert from 'node:assert/strict';
import { spawnSync } from 'node:child_process';
import { describe, test } from 'node:test';
import { fileURLToPath } from 'node:url';

const RUNNER = fileURLToPath(new URL('./mutation/run.py', import.meta.url));

function mutation(...args) {
  const { status, stdout, stderr } = spawnSync('python3', [RUNNER, ...args], {
    encoding: 'utf8',
  });
  return { status, output: `${stdout}${stderr}` };
}

describe('mutant catalog', () => {
  test('every mutant still applies and names existing specs', () => {
    const { status, output } = mutation('--check');

    assert.equal(status, 0, output);
  });

  test('a change to a mutated file selects its mutants', () => {
    const { status, output } = mutation(
      '--files',
      'apps/api/src/domain/discovery/seed-artist-share.ts',
      '--list',
    );

    assert.equal(status, 0, output);
    assert.match(output, /^M11\s/m);
  });

  test('a documentation change selects nothing', () => {
    const { output } = mutation('--files', 'README.md', '--list');

    assert.match(output, /^0 mutants selected/m);
  });
});
