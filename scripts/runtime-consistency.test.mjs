import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { describe, test } from 'node:test';
import { fileURLToPath } from 'node:url';
import { dirname, join } from 'node:path';

const ROOT = join(dirname(fileURLToPath(import.meta.url)), '..');

function read(relativePath) {
  return readFileSync(join(ROOT, relativePath), 'utf8');
}

describe('runtime pins', () => {
  test('Node 22 is declared once in .nvmrc and engines matches that major', () => {
    assert.equal(read('.nvmrc').trim(), '22');

    const pkg = JSON.parse(read('package.json'));
    assert.equal(pkg.engines.node, '^22');
  });

  test('Python 3.13 is declared in apps/ai for uv, pyproject and Railway', () => {
    assert.equal(read('apps/ai/.python-version').trim(), '3.13');
    assert.match(read('apps/ai/pyproject.toml'), /requires-python\s*=\s*">=3\.13,<3\.14"/);
    assert.match(read('apps/ai/pyproject.toml'), /target-version\s*=\s*"py313"/);
  });

  test('local Compose PostgreSQL matches CI on 18 with the PG 18 volume layout', () => {
    const compose = read('docker-compose.yml');
    const ci = read('.github/workflows/ci.yml');

    assert.match(compose, /^\s+image:\s*postgres:18-alpine\s*$/m);
    assert.match(ci, /^\s+image:\s*postgres:18-alpine\s*$/m);
    assert.match(compose, /^name:\s*melofuse\s*$/m);
    assert.match(compose, /melofuse_pg18_data:\/var\/lib\/postgresql\s*$/m);
    assert.match(compose, /^ {2}melofuse_pg18_data:\s*$/m);
    assert.match(compose, /name:\s*melofuse_melofuse_pg18_data/);
    assert.doesNotMatch(compose, /\/var\/lib\/postgresql\/data/);
    assert.doesNotMatch(compose, /postgres:16/);
    assert.doesNotMatch(compose, /^ {2}blendify_pg_data:\s*$/m);
    assert.doesNotMatch(compose, /container_name:/);
  });

  test('local Compose Redis stays on 7-alpine like CI', () => {
    const compose = read('docker-compose.yml');
    const ci = read('.github/workflows/ci.yml');

    assert.match(compose, /^\s+image:\s*redis:7-alpine\s*$/m);
    assert.match(compose, /name:\s*melofuse_melofuse_redis_data/);
    assert.match(ci, /^\s+image:\s*redis:7-alpine\s*$/m);
  });

  test('direct @types/node stays on the Node 22 line', () => {
    for (const manifestPath of ['package.json', 'apps/api/package.json', 'apps/web/package.json']) {
      const manifest = JSON.parse(read(manifestPath));
      assert.equal(manifest.devDependencies['@types/node'], '^22.12.0');
    }

    const lock = JSON.parse(read('package-lock.json'));
    assert.match(lock.packages['node_modules/@types/node'].version, /^22\./);
    assert.match(
      lock.packages['node_modules/cloudflare/node_modules/@types/node'].version,
      /^18\./,
    );

    const dependabot = read('.github/dependabot.yml');
    assert.match(dependabot, /dependency-name:\s*'@types\/node'/);
    assert.match(dependabot, /version-update:semver-major/);
  });

  test('local database ports bind to loopback only', () => {
    const compose = read('docker-compose.yml');
    assert.match(compose, /127\.0\.0\.1:5432:5432/);
    assert.match(compose, /127\.0\.0\.1:6379:6379/);
    assert.doesNotMatch(compose, /^\s+-\s+"5432:5432"\s*$/m);
    assert.doesNotMatch(compose, /^\s+-\s+"6379:6379"\s*$/m);
  });

  test('Prisma stays on 6.19.3 and Dependabot ignores its majors', () => {
    const api = JSON.parse(read('apps/api/package.json'));
    assert.equal(api.dependencies['@prisma/client'], '6.19.3');
    assert.equal(api.devDependencies.prisma, '6.19.3');

    const dependabot = read('.github/dependabot.yml');
    for (const name of ['prisma', '@prisma/client']) {
      const escaped = name.replaceAll('/', '\\/');
      assert.match(
        dependabot,
        new RegExp(
          `- dependency-name: '${escaped}'\n\\s+update-types: \\['version-update:semver-major'\\]`,
        ),
        name,
      );
    }

    const group = dependabot
      .split(/^ {6}prisma:\n/m)[1]
      ?.split(/^ {6}\w[\w-]*:\n/m)[0];
    assert.ok(group, 'prisma group not found');
    assert.match(group, /^ {10}- minor$/m);
    assert.match(group, /^ {10}- patch$/m);
    assert.doesNotMatch(group, /^ {10}- major$/m);
  });
});
