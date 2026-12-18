import { readFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';

export const REQUIRED_JOBS = [
  'quality',
  'test-contracts',
  'test-api',
  'test-web',
  'test-ai',
  'e2e',
  'visual',
];

/**
 * Expected result for each job that the aggregate gate watches.
 * commitlint runs only on pull_request; on push to main it is skipped by design.
 *
 * @param {string} eventName
 * @returns {Record<string, 'success' | 'skipped'>}
 */
export function expectationsFor(eventName) {
  const required = Object.fromEntries(
    REQUIRED_JOBS.map((job) => [job, 'success']),
  );

  if (eventName === 'pull_request') {
    return { commitlint: 'success', ...required };
  }

  if (eventName === 'push') {
    return { commitlint: 'skipped', ...required };
  }

  return { commitlint: 'success', ...required };
}

/**
 * @param {Record<string, { result?: string } | undefined>} needs
 * @param {string} eventName
 * @returns {string[]} human-readable problems; empty when the run is healthy
 */
export function gateProblems(needs, eventName) {
  const expectations = expectationsFor(eventName);

  return Object.entries(expectations)
    .filter(([job, expected]) => needs[job]?.result !== expected)
    .map(
      ([job, expected]) =>
        `${job}: ${needs[job]?.result ?? 'missing'}, expected ${expected}`,
    );
}

function main() {
  const eventName = process.env.EVENT_NAME ?? '';
  const needs = JSON.parse(process.env.NEEDS_JSON ?? '{}');
  const problems = gateProblems(needs, eventName);

  for (const problem of problems) {
    console.error(`ci-gate: ${problem}`);
  }

  if (problems.length > 0) {
    process.exit(1);
  }

  console.log(
    `ci-gate: every job matched its ${eventName || 'unknown'} expectations`,
  );
}

if (process.argv[1] === fileURLToPath(import.meta.url)) {
  main();
}

export function readWorkflow() {
  return readFileSync(
    new URL('../.github/workflows/ci.yml', import.meta.url),
    'utf8',
  );
}

export function readDeployWorkflow() {
  return readFileSync(
    new URL('../.github/workflows/deploy-web.yml', import.meta.url),
    'utf8',
  );
}
