import assert from 'node:assert/strict';
import { describe, test } from 'node:test';
import {
  REQUIRED_JOBS,
  expectationsFor,
  gateProblems,
  readDeployWorkflow,
  readWorkflow,
} from './ci-gate.mjs';

const SUCCESS = Object.fromEntries(
  REQUIRED_JOBS.map((job) => [job, { result: 'success' }]),
);

describe('expectationsFor', () => {
  test('pull requests require commitlint and every suite', () => {
    assert.deepEqual(expectationsFor('pull_request'), {
      commitlint: 'success',
      quality: 'success',
      'test-contracts': 'success',
      'test-api': 'success',
      'test-web': 'success',
      'test-ai': 'success',
      e2e: 'success',
      visual: 'success',
    });
  });

  test('pushes to main keep commitlint skipped', () => {
    assert.deepEqual(expectationsFor('push'), {
      commitlint: 'skipped',
      quality: 'success',
      'test-contracts': 'success',
      'test-api': 'success',
      'test-web': 'success',
      'test-ai': 'success',
      e2e: 'success',
      visual: 'success',
    });
  });

  test('unknown events fail closed by requiring commitlint', () => {
    assert.equal(expectationsFor('workflow_dispatch').commitlint, 'success');
  });
});

describe('gateProblems', () => {
  test('passes a healthy pull request run', () => {
    assert.deepEqual(
      gateProblems(
        { commitlint: { result: 'success' }, ...SUCCESS },
        'pull_request',
      ),
      [],
    );
  });

  test('passes a healthy push to main where commitlint is skipped', () => {
    assert.deepEqual(
      gateProblems({ commitlint: { result: 'skipped' }, ...SUCCESS }, 'push'),
      [],
    );
  });

  test('fails when a required suite failed, was cancelled or was skipped', () => {
    for (const result of ['failure', 'cancelled', 'skipped']) {
      assert.equal(
        gateProblems(
          { commitlint: { result: 'success' }, ...SUCCESS, e2e: { result } },
          'pull_request',
        ).length,
        1,
        result,
      );
    }
  });

  test('fails when a required job is missing from needs', () => {
    const { e2e: _ignored, ...withoutE2e } = {
      commitlint: { result: 'success' },
      ...SUCCESS,
    };
    const problems = gateProblems(withoutE2e, 'pull_request');
    assert.equal(problems.length, 1);
    assert.match(problems[0], /^e2e: missing/);
  });

  test('fails when commitlint succeeds on a push to main', () => {
    assert.equal(
      gateProblems({ commitlint: { result: 'success' }, ...SUCCESS }, 'push')
        .length,
      1,
    );
  });

  test('fails when commitlint is skipped on a pull request', () => {
    assert.equal(
      gateProblems(
        { commitlint: { result: 'skipped' }, ...SUCCESS },
        'pull_request',
      ).length,
      1,
    );
  });

  test('fails when commitlint failed on a pull request', () => {
    for (const result of ['failure', 'cancelled', 'missing']) {
      const needs =
        result === 'missing'
          ? { ...SUCCESS }
          : { commitlint: { result }, ...SUCCESS };
      assert.ok(
        gateProblems(needs, 'pull_request').some((problem) =>
          problem.startsWith('commitlint:'),
        ),
        result,
      );
    }
  });

  test('reports every mismatched job', () => {
    const problems = gateProblems(
      {
        commitlint: { result: 'failure' },
        quality: { result: 'cancelled' },
        'test-contracts': { result: 'success' },
        'test-api': { result: 'skipped' },
        'test-web': { result: 'success' },
        'test-ai': { result: 'success' },
        e2e: { result: 'success' },
        visual: { result: 'success' },
      },
      'pull_request',
    );
    assert.deepEqual(problems, [
      'commitlint: failure, expected success',
      'quality: cancelled, expected success',
      'test-api: skipped, expected success',
    ]);
  });
});

function coveragePublishIf(reportPath) {
  return `\${{ !cancelled() && (steps.coverage.outcome == 'success' || (steps.coverage.outcome == 'failure' && hashFiles('${reportPath}') != '')) }}`;
}

function stepIf(step, label) {
  const match = step.match(/^ {8}if: (.+)$/m);
  assert.ok(match, label);
  return match[1];
}

describe('workflow wiring', () => {
  const workflow = readWorkflow();

  test('keeps the workflow unfiltered so every push and PR still runs all jobs', () => {
    assert.doesNotMatch(workflow, /^\s+paths(-ignore)?:/m);
  });

  test('commitlint remains pull-request only', () => {
    const block = workflow
      .split(/^  commitlint:\n/m)[1]
      ?.split(/^  \w[\w-]*:\n/m)[0];
    assert.ok(block, 'commitlint job not found');
    assert.match(block, /if:\s*github\.event_name\s*==\s*'pull_request'/);
  });

  test('the aggregate gate always runs and consumes every job', () => {
    const block = workflow.split(/^  ci:\n/m)[1];
    assert.ok(block, 'ci job not found');
    assert.match(block, /name:\s*CI\b/);
    assert.match(block, /if:\s*always\(\)/);
    assert.match(
      block,
      /needs:\s*\[commitlint,\s*quality,\s*test-contracts,\s*test-api,\s*test-web,\s*test-ai,\s*e2e,\s*visual\]/,
    );
    assert.match(block, /node scripts\/ci-gate\.mjs/);
  });

  test('Node version comes from .nvmrc', () => {
    assert.match(workflow, /node-version-file:\s*\.nvmrc/);
    assert.doesNotMatch(workflow, /node-version:\s*22\b/);
  });

  test('quality validates the Railway IaC configuration', () => {
    const block = workflow
      .split(/^  quality:\n/m)[1]
      ?.split(/^  \w[\w-]*:\n/m)[0];
    assert.ok(block, 'quality job not found');
    assert.match(block, /npm run check:railway/);
  });

  test('Playwright artifacts stay failure-only with a seven-day retention', () => {
    assert.match(workflow, /if:\s*failure\(\)/);
    assert.match(workflow, /retention-days:\s*7/);
    assert.match(workflow, /apps\/web\/test-results/);
    assert.match(workflow, /apps\/web\/playwright-report/);
  });

  for (const job of [
    'commitlint',
    'quality',
    'test-contracts',
    'test-api',
    'test-web',
    'test-ai',
    'e2e',
    'visual',
    'ci',
  ]) {
    test(`${job} declares a timeout`, () => {
      const block = workflow
        .split(new RegExp(`^  ${job}:\\n`, 'm'))[1]
        ?.split(/^  \w[\w-]*:\n/m)[0];
      assert.ok(block, `job ${job} not found`);
      assert.match(block, /timeout-minutes:\s*\d+/);
    });
  }

  test('quality runs the script tests that lock the gate and runtime pins', () => {
    const block = workflow
      .split(/^  quality:\n/m)[1]
      ?.split(/^  \w[\w-]*:\n/m)[0];
    assert.ok(block, 'quality job not found');
    assert.match(block, /npm run test:scripts/);
  });

  test('the visual job runs the visual suite and keeps artifacts failure-only', () => {
    const block = workflow
      .split(/^  visual:\n/m)[1]
      ?.split(/^  \w[\w-]*:\n/m)[0];
    assert.ok(block, 'visual job not found');
    assert.match(block, /npm run visual:ai -w @melofuse\/web/);
    assert.match(block, /if:\s*failure\(\)/);
  });

  test('quality builds the web app with the production flags', () => {
    const viteFlags = (source) =>
      Object.fromEntries(
        [...source.matchAll(/^\s+(VITE_\w+):\s*(.+)$/gm)].map(
          ([, name, value]) => [name, value],
        ),
      );
    const block = workflow
      .split(/^  quality:\n/m)[1]
      ?.split(/^  \w[\w-]*:\n/m)[0];
    assert.ok(block, 'quality job not found');
    const production = viteFlags(readDeployWorkflow());
    assert.ok(Object.keys(production).length > 0, 'no production flags found');
    assert.deepEqual(viteFlags(block), production);
  });

  test('Python in CI is installed from apps/ai via locked uv sync', () => {
    const block = workflow
      .split(/^  test-ai:\n/m)[1]
      ?.split(/^  \w[\w-]*:\n/m)[0];
    assert.ok(block, 'test-ai job not found');
    assert.match(block, /working-directory:\s*apps\/ai/);
    assert.match(block, /uv sync --locked/);
  });

  test('suite jobs collect coverage once and publish a seven-day report after that command', () => {
    const expected = [
      [
        'test-contracts',
        /npm run test:cov -w @melofuse\/contracts/,
        'packages/contracts/coverage/coverage-summary.json',
        'packages/contracts/coverage/**',
        /name: coverage-contracts/,
      ],
      [
        'test-api',
        /npm run test:cov:api/,
        'apps/api/coverage/coverage-summary.json',
        'apps/api/coverage/**',
        /name: coverage-api/,
      ],
      [
        'test-web',
        /npm run test:cov:web/,
        'apps/web/coverage/coverage-summary.json',
        'apps/web/coverage/**',
        /name: coverage-web/,
      ],
      [
        'test-ai',
        /npm run test:cov:ai/,
        'apps/ai/coverage/coverage.json',
        'apps/ai/coverage/**',
        /name: coverage-ai/,
      ],
    ];

    for (const [job, command, summaryFile, reportGlob, artifact] of expected) {
      const block = workflow
        .split(new RegExp(`^  ${job}:\\n`, 'm'))[1]
        ?.split(/^  \w[\w-]*:\n/m)[0];
      assert.ok(block, `${job} not found`);
      assert.equal(
        [...block.matchAll(new RegExp(command.source, 'g'))].length,
        1,
        job,
      );
      assert.match(block, artifact, job);
      assert.match(block, /retention-days:\s*7/, job);
      assert.match(block, /if-no-files-found:\s*error/, job);
      assert.doesNotMatch(block, /if:\s*success\(\)\s*\|\|\s*failure\(\)/, job);
      assert.doesNotMatch(block, /if:\s*always\(\)/, job);
      assert.doesNotMatch(block, /npm test -w @melofuse\/contracts/);
      assert.doesNotMatch(block, /npm run test:api(?![\w:-])/);
      assert.doesNotMatch(block, /npm run test:web(?![\w:-])/);
      assert.doesNotMatch(block, /uv run pytest/);

      const steps = block.split(/\n(?= {6}- )/);
      const coverageSteps = steps.filter((step) => /\bid:\s*coverage\b/.test(step));
      assert.equal(coverageSteps.length, 1, job);
      assert.match(coverageSteps[0], command, job);
      assert.doesNotMatch(coverageSteps[0], /\bif:/, job);
      assert.doesNotMatch(coverageSteps[0], /continue-on-error/, job);

      const summaryStep = steps.find((step) => /Write .+ coverage summary/.test(step));
      const uploadStep = steps.find((step) => /name: Upload .+ coverage\n/.test(step));
      assert.ok(summaryStep, `${job} summary`);
      assert.ok(uploadStep, `${job} upload`);
      assert.equal(stepIf(summaryStep, job), coveragePublishIf(summaryFile), job);
      assert.equal(stepIf(uploadStep, job), coveragePublishIf(reportGlob), job);
      assert.match(uploadStep, /if-no-files-found:\s*error/, job);
      assert.doesNotMatch(summaryStep, /continue-on-error/, job);
      assert.doesNotMatch(uploadStep, /continue-on-error/, job);
    }

    const e2e = workflow.split(/^  e2e:\n/m)[1]?.split(/^  \w[\w-]*:\n/m)[0];
    assert.match(e2e, /npm run test:e2e/);
    assert.doesNotMatch(e2e, /test:cov/);
  });

  test('successful coverage uploads one explicit LCOV report to Codecov', () => {
    const expected = [
      ['test-contracts', 'packages/contracts', 'lcov-contracts.info', 'contracts'],
      ['test-api', 'apps/api', 'lcov-api.info', 'api'],
      ['test-web', 'apps/web', 'lcov-web.info', 'web'],
      ['test-ai', 'apps/ai', 'lcov-ai.info', 'ai'],
    ];
    const afterCoverage = "${{ success() && steps.coverage.outcome == 'success' }}";
    const afterPrepare =
      "${{ success() && steps.coverage.outcome == 'success' && steps.codecov-lcov.outcome == 'success' }}";

    for (const [job, prefix, report, flag] of expected) {
      const block = workflow
        .split(new RegExp(`^  ${job}:\\n`, 'm'))[1]
        ?.split(/^  \w[\w-]*:\n/m)[0];
      const steps = block.split(/\n(?= {6}- )/);
      const prepare = steps.find((step) => /Prepare .+ coverage for Codecov/.test(step));
      const upload = steps.find((step) => /Upload .+ coverage to Codecov/.test(step));
      assert.ok(prepare, `${job} prepare`);
      assert.ok(upload, `${job} codecov`);
      assert.match(prepare, /\bid:\s*codecov-lcov\b/, job);
      assert.equal(stepIf(prepare, job), afterCoverage, job);
      assert.equal(stepIf(upload, job), afterPrepare, job);
      assert.match(prepare, /continue-on-error:\s*true/, job);
      assert.match(upload, /continue-on-error:\s*true/, job);
      assert.match(upload, /timeout-minutes:\s*5/, job);
      assert.match(
        prepare,
        new RegExp(
          `node scripts/prepare-codecov-lcov\\.mjs ${prefix}/coverage/lcov\\.info ${prefix} "\\$RUNNER_TEMP/${report}"`,
        ),
        job,
      );
      assert.match(upload, /token: \${{ secrets\.CODECOV_TOKEN }}/, job);
      assert.match(upload, /disable_search:\s*true/, job);
      assert.match(upload, /fail_ci_if_error:\s*false/, job);
      assert.ok(upload.includes(`files: \${{ runner.temp }}/${report}`), job);
      assert.ok(upload.includes(`flags: ${flag}\n`), job);
      assert.doesNotMatch(upload, /use_oidc|directory:/, job);
      assert.doesNotMatch(block, /id-token:/, job);

      const artifact = steps.find((step) => /name: Upload .+ coverage\n/.test(step));
      assert.ok(steps.indexOf(artifact) < steps.indexOf(prepare), job);
      assert.ok(steps.indexOf(prepare) < steps.indexOf(upload), job);
    }

    assert.equal([...workflow.matchAll(/codecov\/codecov-action@[a-f0-9]{40} # v7\.1\.1/g)].length, 4);
    const e2e = workflow.split(/^  e2e:\n/m)[1]?.split(/^  \w[\w-]*:\n/m)[0];
    assert.doesNotMatch(e2e, /codecov/i);
    assert.doesNotMatch(workflow, /id-token:|use_oidc|pull_request_target/);
  });
});

const PINNED_ACTION =
  /^(?<repo>[A-Za-z0-9_.-]+\/[A-Za-z0-9_.-]+)@(?<sha>[a-f0-9]{40})$/;
const VERSION_COMMENT = /^v\d+(?:\.\d+){0,2}$/;
const USES_LINE =
  /^\s+(?:-\s+)?uses:\s+(?<spec>\S+)(?:\s+#\s+(?<version>\S+))?\s*$/gm;

function externalActions(source) {
  return [...source.matchAll(USES_LINE)].flatMap((match) => {
    const spec = match.groups.spec;
    if (spec.startsWith('./') || spec.startsWith('docker://')) {
      return [];
    }
    return [{ spec, version: match.groups.version ?? '', line: match[0].trim() }];
  });
}

describe('GitHub Actions supply chain', () => {
  for (const [name, source] of [
    ['CI', readWorkflow()],
    ['Deploy Web', readDeployWorkflow()],
  ]) {
    test(`${name} pins every external action to a full commit SHA and version comment`, () => {
      const actions = externalActions(source);
      assert.ok(actions.length > 0, `${name} has no external actions`);

      for (const action of actions) {
        const pinned = PINNED_ACTION.exec(action.spec);
        assert.ok(
          pinned,
          `${name}: expected owner/action@<40-char-sha>, got ${action.line}`,
        );
        assert.match(
          action.version,
          VERSION_COMMENT,
          `${name}: missing readable version on ${action.line}`,
        );
      }
    });

    test(`${name} does not leave GITHUB_TOKEN in the git credential helper`, () => {
      const checkouts = [...source.matchAll(/uses:\s+actions\/checkout@[a-f0-9]{40}/g)];
      const persistFalse = [
        ...source.matchAll(/persist-credentials:\s*false/g),
      ];
      assert.equal(
        persistFalse.length,
        checkouts.length,
        `${name}: every checkout must set persist-credentials: false`,
      );
    });

    test(`${name} does not use pull_request_target`, () => {
      assert.doesNotMatch(source, /pull_request_target/);
    });
  }

  test('CI keeps workflow-level contents:read and does not raise job permissions', () => {
    const workflow = readWorkflow();
    assert.match(workflow, /^permissions:\n  contents:\s*read\n/m);
    assert.doesNotMatch(workflow, /^\s{2}permissions:/m);
  });

  test('Deploy Web keeps workflow-level contents:read', () => {
    const workflow = readDeployWorkflow();
    assert.match(workflow, /^permissions:\n  contents:\s*read\n/m);
    assert.match(
      workflow,
      /github\.event\.workflow_run\.event == 'push'/,
    );
  });
});
