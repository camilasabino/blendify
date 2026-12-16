'use strict';

const { execFileSync } = require('node:child_process');
const fs = require('node:fs');
const path = require('node:path');

const REPO_ROOT = path.resolve(__dirname, '../..');
const API_ROOT = path.join(REPO_ROOT, 'apps/api');
// Never apps/api/dist: `nest start --watch` owns that directory.
const BUILD_DIR = path.join(API_ROOT, '.cache/generation-benchmark');

function bin(name) {
  for (const root of [API_ROOT, REPO_ROOT]) {
    const candidate = path.join(root, 'node_modules/.bin', name);
    if (fs.existsSync(candidate)) {
      return candidate;
    }
  }
  throw new Error(`${name} not found; run npm install`);
}

function buildApi() {
  const options = { cwd: API_ROOT, stdio: 'inherit' };
  execFileSync('npm', ['run', '-s', 'build:contracts'], {
    cwd: REPO_ROOT,
    stdio: 'inherit',
  });
  fs.rmSync(BUILD_DIR, { recursive: true, force: true });
  execFileSync(
    bin('tsc'),
    [
      '-p',
      'tsconfig.build.json',
      '--outDir',
      BUILD_DIR,
      '--incremental',
      'false',
    ],
    options,
  );
  execFileSync(
    bin('tsc-alias'),
    ['-p', 'tsconfig.build.json', '--outDir', BUILD_DIR],
    options,
  );
  fs.cpSync(
    path.join(API_ROOT, 'src/domain/genre/data'),
    path.join(BUILD_DIR, 'domain/genre/data'),
    { recursive: true },
  );
}

function removeBuild() {
  fs.rmSync(BUILD_DIR, { recursive: true, force: true });
}

function loadApi(modulePath) {
  return require(path.join(BUILD_DIR, modulePath));
}

function requireFromApi(packageName) {
  return require(require.resolve(packageName, { paths: [API_ROOT] }));
}

module.exports = { REPO_ROOT, buildApi, removeBuild, loadApi, requireFromApi };
