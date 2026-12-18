'use strict';

const { execFileSync } = require('node:child_process');
const fs = require('node:fs');
const os = require('node:os');
const path = require('node:path');
const {
  REPO_ROOT,
  buildApi,
  removeBuild,
  requireFromApi,
} = require('./build.cjs');
const { runLiveBenchmark } = require('./live.cjs');

const PAUSE_BETWEEN_SCENARIOS_MS = 60_000;
const REQUIRED_ENV = [
  'SPOTIFY_CLIENT_ID',
  'SPOTIFY_CLIENT_SECRET',
  'LASTFM_API_KEY',
  'REDIS_URL',
];

function fail(message) {
  console.error(message);
  process.exit(2);
}

function parseArgs(argv) {
  const outIndex = argv.indexOf('--out');
  const out = outIndex >= 0 ? argv[outIndex + 1] : undefined;
  if (!argv.includes('--confirm-live')) {
    fail(
      'This calls the real Spotify and Last.fm APIs. Pass --confirm-live to run it.',
    );
  }
  if (!out) {
    fail('Pass --out <directory outside the repository>.');
  }
  const outDir = path.resolve(out);
  if (!path.relative(REPO_ROOT, outDir).startsWith('..')) {
    fail('--out must be outside the repository.');
  }
  if (fs.existsSync(path.join(outDir, 'results.json'))) {
    fail(
      '--out already holds a results.json. A run is never overwritten; pick a new directory.',
    );
  }
  return outDir;
}

function git(...args) {
  return execFileSync('git', args, { cwd: REPO_ROOT, encoding: 'utf8' }).trim();
}

async function main() {
  const outDir = parseArgs(process.argv.slice(2));
  const missing = REQUIRED_ENV.filter((key) => !process.env[key]?.trim());
  if (missing.length > 0) {
    fail(`Missing environment variables: ${missing.join(', ')}`);
  }

  process.on('exit', removeBuild);
  buildApi();
  const axios = requireFromApi('axios');
  const transport = axios.getAdapter(axios.defaults.adapter);

  const { report } = await runLiveBenchmark({
    env: process.env,
    transport,
    outFile: path.join(outDir, 'results.json'),
    pauseMs: PAUSE_BETWEEN_SCENARIOS_MS,
    log: (line) => console.log(`[${new Date().toISOString()}] ${line}`),
    meta: {
      commit: git('rev-parse', 'HEAD'),
      productTreeClean:
        git('status', '--porcelain', '--', 'apps', 'packages') === '',
      node: process.version,
      platform: `${os.platform()} ${os.release()} ${os.arch()}`,
    },
  });

  // An interrupted generation may still hold pending work; do not wait for it.
  process.exit(report.stopReason ? 1 : 0);
}

main().catch((error) => {
  if (error?.code === 'SHARED_BUDGET_UNAVAILABLE') {
    fail(error.message);
  }
  fail(`Benchmark crashed: ${error?.code ?? error?.name ?? 'UNKNOWN'}`);
});
