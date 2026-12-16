import assert from 'node:assert/strict'
import { readFileSync } from 'node:fs'
import { describe, test } from 'node:test'

import { runRailwayDeploy, summarize } from './railway-deploy.mjs'
import {
  SERVICES,
  commitHashOf,
  matchesWatch,
  parseCiRuns,
  parseGraphql,
  pathsFromNameStatus,
  planDeployment,
  pollDeployment,
  recoverDeployment,
  relationshipOf,
  selectBaseline,
} from './railway-deploy-plan.mjs'

function sha(label) {
  return Buffer.from(label).toString('hex').padEnd(40, '0').slice(0, 40)
}

const base = sha('base')
const apiCommit = sha('api1')
const aiCommit = sha('ai01')
const docs = sha('docs')

const history = [
  { sha: base, files: ['README.md'] },
  { sha: apiCommit, files: ['apps/api/src/a.ts'] },
  { sha: aiCommit, files: ['apps/ai/app/main.py'] },
  { sha: docs, files: ['docs/deployment.md'] },
]

function lineIndex(line) {
  const index = new Map(line.map((item, position) => [item, position]))

  return (ancestor, descendant) => {
    const from = index.get(ancestor)
    const to = index.get(descendant)

    if (from === undefined || to === undefined) {
      return null
    }

    return from <= to
  }
}

function filesBetween(commits, from, to) {
  const start = commits.findIndex((commit) => commit.sha === from)
  const end = commits.findIndex((commit) => commit.sha === to)

  return commits.slice(start + 1, end + 1).flatMap((commit) => commit.files)
}

function planAt(service, candidate, baselineSha, extra = {}) {
  const line = history.map((commit) => commit.sha)
  const isAncestor = lineIndex(line)

  return planDeployment({
    enabled: extra.enabled ?? true,
    service,
    candidateSha: candidate,
    onMain: extra.onMain ?? true,
    ci: extra.ci ?? 'success',
    baseline: extra.baseline ?? {
      status: 'known',
      sha: baselineSha,
      id: 'live',
    },
    relationship:
      extra.relationship ??
      relationshipOf(baselineSha, candidate, isAncestor),
    changedFiles:
      extra.changedFiles ?? filesBetween(history, baselineSha, candidate),
    inProgress: extra.inProgress ?? [],
    isAncestor,
    laterGreenSha: extra.laterGreenSha,
  })
}

function json(status, body) {
  return {
    status,
    json: async () => body,
  }
}

function ciRun(head, conclusion = 'success') {
  return {
    head_sha: head,
    event: 'push',
    head_branch: 'main',
    conclusion,
    path: '.github/workflows/ci.yml',
  }
}

function deployment(id, status, commit, createdAt) {
  return {
    id,
    status,
    createdAt,
    meta: { commitHash: commit },
  }
}

function clock() {
  let now = 0

  return {
    now: () => now,
    sleep: async (ms) => {
      now += ms
    },
  }
}

function gitFor(line, nameStatus = '') {
  const index = new Map(line.map((item, position) => [item, position]))
  const tip = line.at(-1)

  return async (args) => {
    if (args[0] === 'merge-base' && args[1] === '--is-ancestor') {
      const ancestor = args[2]
      const descendant = args[3] === 'origin/main' ? tip : args[3]
      const from = index.get(ancestor)
      const to = index.get(descendant)

      if (from === undefined || to === undefined) {
        return { code: 128, stdout: '' }
      }

      return { code: from <= to ? 0 : 1, stdout: '' }
    }

    if (args[0] === 'diff') {
      return {
        code: 0,
        stdout: typeof nameStatus === 'function' ? nameStatus(args) : nameStatus,
      }
    }

    return { code: 128, stdout: '' }
  }
}

function railwayEnv(candidate, overrides = {}) {
  return {
    RAILWAY_DEPLOY_ENABLED: 'true',
    RAILWAY_SERVICE: 'api',
    CANDIDATE_SHA: candidate,
    GITHUB_TOKEN: 'github-token',
    GITHUB_REPOSITORY: 'camilasabino/melofuse',
    RAILWAY_TOKEN: 'project-token-secret',
    RAILWAY_PROJECT_ID: 'project',
    RAILWAY_ENVIRONMENT_ID: 'environment',
    RAILWAY_API_SERVICE_ID: 'api-service',
    RAILWAY_AI_SERVICE_ID: 'ai-service',
    ...overrides,
  }
}

describe('watch patterns', () => {
  test('keeps the Railway IaC patterns, including README exclusions', () => {
    const source = readFileSync(
      new URL('../.railway/railway.ts', import.meta.url),
      'utf8',
    )

    for (const name of ['api', 'ai']) {
      const start = source.indexOf(`service('${name}'`)
      const slice = source.slice(start, source.indexOf('env:', start))
      const body = slice.match(/watchPatterns:\s*\[([\s\S]*?)\]/)[1]
      const patterns = [...body.matchAll(/'([^']+)'/g)].map((match) => match[1])

      assert.deepEqual(patterns, SERVICES[name].watch)
    }

    assert.doesNotMatch(source, /checkSuites/)
  })

  test('matches each service and ignores excluded readmes', () => {
    assert.equal(matchesWatch('apps/api/src/a.ts', SERVICES.api.watch), true)
    assert.equal(matchesWatch('apps/api/README.md', SERVICES.api.watch), false)
    assert.equal(
      matchesWatch('packages/contracts/src/index.ts', SERVICES.api.watch),
      true,
    )
    assert.equal(
      matchesWatch('packages/contracts/README.md', SERVICES.api.watch),
      false,
    )
    assert.equal(matchesWatch('package.json', SERVICES.api.watch), true)
    assert.equal(matchesWatch('apps/web/package.json', SERVICES.api.watch), false)
    assert.equal(matchesWatch('apps/ai/app/main.py', SERVICES.ai.watch), true)
    assert.equal(matchesWatch('apps/ai/README.md', SERVICES.ai.watch), false)
    assert.equal(matchesWatch('apps/ai/.env.example', SERVICES.ai.watch), true)
    assert.equal(matchesWatch('docs/deployment.md', SERVICES.api.watch), false)
  })
})

describe('tree diff parsing', () => {
  test('collects every path in a rename, not only the last commit name', () => {
    const paths = pathsFromNameStatus(
      [
        'M\tapps/api/src/a.ts',
        'R100\tapps/api/old.ts\tapps/web/new.ts',
        'D\tapps/ai/README.md',
        '',
      ].join('\n'),
    )

    assert.deepEqual(paths, [
      'apps/api/src/a.ts',
      'apps/api/old.ts',
      'apps/web/new.ts',
      'apps/ai/README.md',
    ])
  })
})

describe('GraphQL responses', () => {
  test('rejects an errors array even when HTTP status is 200 and data is present', () => {
    const parsed = parseGraphql(200, {
      errors: [{ message: 'project-token-secret' }],
      data: { deployments: { edges: [] } },
    })

    assert.deepEqual(parsed, { ok: false, reason: 'graphql' })
  })

  test('rejects non-2xx and malformed bodies', () => {
    assert.equal(parseGraphql(401, { data: {} }).reason, 'http')
    assert.equal(parseGraphql(200, null).reason, 'malformed')
    assert.equal(parseGraphql(200, { data: null }).reason, 'malformed')
  })

  test('reads a full commit hash and ignores a short one', () => {
    assert.equal(commitHashOf({ commitHash: base }), base)
    assert.equal(commitHashOf(JSON.stringify({ commitHash: base })), base)
    assert.equal(commitHashOf({ commitHash: 'abc' }), null)
  })
})

describe('CI runs', () => {
  test('accepts only a successful push of ci.yml on main for that SHA', () => {
    assert.equal(parseCiRuns(200, { workflow_runs: [ciRun(base)] }, base).success, true)
    assert.equal(
      parseCiRuns(200, { workflow_runs: [ciRun(base, 'failure')] }, base).success,
      false,
    )
    assert.equal(
      parseCiRuns(200, { workflow_runs: [ciRun(base, 'cancelled')] }, base)
        .success,
      false,
    )
    assert.equal(parseCiRuns(200, { workflow_runs: [] }, base).success, false)
    assert.equal(parseCiRuns(500, {}, base).reason, 'github-error')
  })
})

describe('active deployment baseline', () => {
  test('uses the active deployment even when its createdAt is older', () => {
    const selected = selectBaseline([
      deployment('rollback', 'SUCCESS', base, '2026-12-13T07:00:00.000Z'),
    ])

    assert.deepEqual(selected, { status: 'known', sha: base, id: 'rollback' })
  })

  test('treats replicas of the same commit as one baseline', () => {
    const selected = selectBaseline([
      deployment('replica-a', 'SUCCESS', base, '2026-12-13T08:00:00.000Z'),
      deployment('replica-b', 'SUCCESS', base, '2026-12-13T08:00:01.000Z'),
    ])

    assert.equal(selected.status, 'known')
    assert.equal(selected.sha, base)
  })

  test('fails closed when two active deployments have different commits', () => {
    const selected = selectBaseline([
      deployment('current', 'SUCCESS', docs, '2026-12-13T09:00:00.000Z'),
      deployment('rollback', 'SUCCESS', base, '2026-12-13T09:01:00.000Z'),
    ])

    assert.equal(selected.status, 'unreadable')
  })

  test('fails closed when no deployment is active or its commit cannot be read', () => {
    assert.equal(selectBaseline([]).status, 'unknown')
    assert.equal(
      selectBaseline([
        deployment('building', 'DEPLOYING', base, '2026-12-13T08:00:00.000Z'),
      ]).status,
      'unreadable',
    )
    assert.equal(
      selectBaseline([
        {
          id: 'live',
          status: 'SUCCESS',
          createdAt: '2026-12-13T08:00:00.000Z',
          meta: {},
        },
      ]).status,
      'unreadable',
    )
  })
})

describe('reconciliation plan', () => {
  test('deploys each service for its own commit and carries accumulated files forward', () => {
    assert.equal(planAt('api', apiCommit, base).action, 'deploy')
    assert.equal(planAt('ai', apiCommit, base).reason, 'no-watched-changes')
    assert.equal(planAt('ai', aiCommit, base).action, 'deploy')
    assert.equal(planAt('api', docs, base).action, 'deploy')
    assert.equal(planAt('ai', docs, base).action, 'deploy')
    assert.equal(planAt('api', docs, apiCommit).reason, 'no-watched-changes')
    assert.equal(planAt('ai', docs, apiCommit).action, 'deploy')
  })

  test('deploys when the tip commit is unrelated and earlier deploys were skipped or failed', () => {
    const decision = planAt('api', docs, base)

    assert.equal(decision.action, 'deploy')
    assert.equal(decision.reason, 'pending-changes')
    assert.deepEqual(filesBetween(history, base, docs), [
      'apps/api/src/a.ts',
      'apps/ai/app/main.py',
      'docs/deployment.md',
    ])
  })

  test('does not skip only because a later SHA already has green CI', () => {
    const decision = planAt('api', apiCommit, base, {
      laterGreenSha: docs,
    })

    assert.equal(decision.action, 'deploy')
    assert.equal(decision.sha, apiCommit)
  })

  test('does not deploy an obsolete SHA over a newer success', () => {
    const decision = planAt('api', apiCommit, docs)

    assert.equal(decision.action, 'skip')
    assert.equal(decision.reason, 'obsolete')
  })

  test('does not deploy a SHA that is already the active success', () => {
    const decision = planAt('api', docs, docs, { changedFiles: ['apps/api/src/a.ts'] })

    assert.equal(decision.reason, 'already-active')
  })

  test('does not accept the active SHA while an older deployment is still queued', () => {
    const decision = planAt('api', docs, docs, {
      inProgress: [{ id: 'queued-old', sha: base, status: 'QUEUED' }],
    })

    assert.equal(decision.action, 'wait')
    assert.equal(decision.reason, 'older-in-progress')
    assert.equal(decision.deploymentId, 'queued-old')
  })

  test('adopts an in-progress deployment of the same SHA', () => {
    const decision = planAt('api', docs, base, {
      inProgress: [{ id: 'building', sha: docs, status: 'BUILDING' }],
    })

    assert.deepEqual(decision, {
      action: 'adopt',
      reason: 'already-in-progress',
      sha: docs,
      deploymentId: 'building',
    })
  })

  test('waits on a newer in-progress deployment instead of deploying over it', () => {
    const decision = planAt('api', apiCommit, base, {
      inProgress: [{ id: 'newer', sha: docs, status: 'DEPLOYING' }],
    })

    assert.equal(decision.action, 'wait')
    assert.equal(decision.reason, 'newer-in-progress')
    assert.equal(decision.deploymentId, 'newer')
  })

  test('waits on an older in-progress deployment without treating it as stale', () => {
    const decision = planAt('api', docs, base, {
      inProgress: [{ id: 'migrate', sha: apiCommit, status: 'DEPLOYING' }],
    })

    assert.equal(decision.reason, 'older-in-progress')
    assert.equal(decision.deploymentId, 'migrate')
  })

  test('refuses failed, cancelled, missing, or non-main CI', () => {
    for (const ci of ['failure', 'cancelled', 'missing', 'pending']) {
      assert.equal(planAt('api', docs, base, { ci }).reason, 'ci-not-green')
    }

    assert.equal(planAt('api', docs, base, { onMain: false }).reason, 'not-on-main')
  })

  test('stays disabled even when watched files are pending', () => {
    assert.equal(
      planAt('api', docs, base, { enabled: false }).reason,
      'disabled',
    )
  })

  test('fails closed on an unknown baseline, an unreadable one, or diverged history', () => {
    assert.equal(
      planAt('api', docs, base, { baseline: { status: 'unknown' } }).reason,
      'baseline-unknown',
    )
    assert.equal(
      planAt('api', docs, base, { baseline: { status: 'unreadable' } }).reason,
      'baseline-unreadable',
    )
    assert.equal(
      planAt('api', docs, base, { relationship: 'diverged' }).reason,
      'history-diverged',
    )
    assert.equal(
      planAt('api', docs, base, { relationship: 'unknown' }).reason,
      'history-unknown',
    )
  })
})

describe('mutation recovery', () => {
  test('adopts the single deployment created for the SHA and refuses anything else', () => {
    const created = [deployment('created', 'BUILDING', docs, '2026-12-13T09:00:00.000Z')]

    assert.equal(recoverDeployment(docs, created).deploymentId, 'created')
    assert.equal(recoverDeployment(docs, []).reason, 'mutation-ambiguous')
    assert.equal(
      recoverDeployment(docs, [
        deployment('one', 'BUILDING', docs, '2026-12-13T09:00:00.000Z'),
        deployment('two', 'QUEUED', docs, '2026-12-13T09:01:00.000Z'),
      ]).reason,
      'mutation-ambiguous',
    )
  })
})

describe('polling', () => {
  test('returns success after a non-terminal status and times out when it never finishes', async () => {
    const time = clock()
    let reads = 0
    const succeeded = await pollDeployment({
      readStatus: async () => {
        reads += 1
        return { ok: true, status: reads < 3 ? 'BUILDING' : 'SUCCESS' }
      },
      sleep: time.sleep,
      now: time.now,
      timeoutMs: 50,
      intervalMs: 10,
    })
    assert.deepEqual(succeeded, { ok: true, status: 'SUCCESS' })

    const timedOut = await pollDeployment({
      readStatus: async () => ({ ok: true, status: 'BUILDING' }),
      sleep: time.sleep,
      now: time.now,
      timeoutMs: 25,
      intervalMs: 10,
    })

    assert.equal(timedOut.reason, 'timeout')
    assert.equal(timedOut.status, 'BUILDING')
  })
})

describe('deploy runner', () => {
  const line = history.map((commit) => commit.sha)

  function harness(options) {
    const events = []
    const calls = []
    let mutations = 0
    const time = clock()
    const phase = { name: 'initial', held: 'BUILDING' }

    const fetch = async (url, init = {}) => {
      calls.push({ url, body: init.body, headers: init.headers })

      if (String(url).includes('api.github.com')) {
        if (options.githubStatus) {
          return json(options.githubStatus, {})
        }

        return json(200, {
          workflow_runs: [
            ciRun(options.candidate ?? docs, options.ciConclusion ?? 'success'),
          ],
        })
      }

      const body = JSON.parse(init.body)

      if (body.query.includes('serviceInstanceDeployV2')) {
        mutations += 1

        if (options.mutation === 'throw') {
          phase.name = 'created'
          throw new Error('socket reset')
        }

        if (options.mutation === 'errors') {
          return json(200, {
            errors: [{ message: 'project-token-secret leaked' }],
            data: { serviceInstanceDeployV2: 'should-not-be-used' },
          })
        }

        phase.name = 'created'

        return json(200, { data: { serviceInstanceDeployV2: 'dep-new' } })
      }

      if (options.railwayStatus || options.railwayBody) {
        return json(
          options.railwayStatus ?? 200,
          options.railwayBody ?? { data: { deployments: { edges: [] } } },
        )
      }

      if (body.query.includes('activeDeployments')) {
        const nodes =
          options.active?.(phase.name) ??
          options.successes?.(phase.name) ?? [
            deployment('live', 'SUCCESS', base, '2026-12-13T08:00:00.000Z'),
          ]

        return json(200, {
          data: { serviceInstance: { activeDeployments: nodes } },
        })
      }

      if (body.query.includes('deployment(')) {
        const queued = options.statuses ?? ['SUCCESS']
        const status = queued.length > 0 ? queued.shift() : phase.held
        phase.held = status

        if (status === 'SUCCESS' || status === 'FAILED') {
          phase.name = status
        }

        return json(200, {
          data: { deployment: { id: body.variables.id, status } },
        })
      }

      const statuses = body.variables.input.status.in
      const successOnly = statuses.length === 1 && statuses[0] === 'SUCCESS'
      const nodes = successOnly
        ? (options.successes?.(phase.name) ?? [
            deployment('live', 'SUCCESS', base, '2026-12-13T08:00:00.000Z'),
          ])
        : (options.running?.(phase.name) ?? [])

      return json(200, {
        data: { deployments: { edges: nodes.map((node) => ({ node })) } },
      })
    }

    const run = (command, envOverrides = {}) =>
      runRailwayDeploy({
        command,
        env: railwayEnv(options.candidate ?? docs, envOverrides),
        fetch,
        git: options.git ?? gitFor(line, options.nameStatus ?? 'M\tapps/api/src/a.ts\n'),
        sleep: time.sleep,
        now: time.now,
        pollTimeoutMs: options.pollTimeoutMs ?? 50,
        pollIntervalMs: options.pollIntervalMs ?? 10,
        requestTimeoutMs: 1000,
        log: (event) => events.push(event),
      })

    return { calls, events, run, mutations: () => mutations }
  }

  test('does not call GitHub or Railway while the flag is off', async () => {
    const deploy = harness({})
    const result = await deploy.run('deploy', { RAILWAY_DEPLOY_ENABLED: 'false' })

    assert.equal(result.reason, 'disabled')
    assert.equal(result.exitCode, 0)
    assert.equal(deploy.calls.length, 0)
  })

  test('guard checks main and CI and does not call Railway', async () => {
    const deploy = harness({})
    const result = await deploy.run('guard')

    assert.equal(result.action, 'ready')
    assert.equal(result.exitCode, 0)
    assert.equal(
      deploy.calls.some((call) => String(call.url).includes('backboard.railway.com')),
      false,
    )
    assert.equal(JSON.stringify(result).includes('project-token-secret'), false)
  })

  test('refuses a failed or cancelled CI run before Railway', async () => {
    for (const ciConclusion of ['failure', 'cancelled']) {
      const deploy = harness({ ciConclusion })
      const result = await deploy.run('deploy')

      assert.equal(result.reason, 'ci-not-green')
      assert.equal(
        deploy.calls.some((call) =>
          String(call.url).includes('backboard.railway.com'),
        ),
        false,
      )
    }
  })

  test('refuses a GitHub HTTP error and a Railway GraphQL error without mutating', async () => {
    const github = harness({ githubStatus: 503 })
    assert.equal((await github.run('deploy')).reason, 'github-error')
    assert.equal(github.mutations(), 0)

    const railway = harness({
      railwayStatus: 200,
      railwayBody: {
        errors: [{ message: 'project-token-secret' }],
        data: { deployments: { edges: [] } },
      },
    })
    const result = await railway.run('deploy')

    assert.equal(result.reason, 'graphql')
    assert.equal(result.exitCode, 1)
    assert.equal(railway.mutations(), 0)
    assert.equal(JSON.stringify(result).includes('project-token-secret'), false)
  })

  test('diffs the active SHA against the candidate and deploys that SHA once', async () => {
    const seen = []
    const deploy = harness({
      git: gitFor(line, (args) => {
        seen.push(args)
        return 'A\tapps/api/src/from-skipped.ts\nM\tdocs/deployment.md\n'
      }),
      statuses: ['BUILDING', 'SUCCESS'],
    })
    const result = await deploy.run('deploy')

    assert.equal(result.exitCode, 0)
    assert.equal(result.status, 'SUCCESS')
    assert.equal(result.sha, docs)
    assert.equal(deploy.mutations(), 1)
    assert.deepEqual(seen[0].slice(-2), [base, docs])
    assert.equal(seen[0].includes('docs^'), false)
    const mutation = deploy.calls.find((call) =>
      String(call.body).includes('serviceInstanceDeployV2'),
    )
    assert.equal(JSON.parse(mutation.body).variables.commitSha, docs)
  })

  test('reconciles the active rollback SHA when a newer SUCCESS is only historical', async () => {
    const seen = []
    const deploy = harness({
      active: () => [
        deployment('rollback', 'SUCCESS', base, '2026-12-13T07:00:00.000Z'),
      ],
      successes: () => [
        deployment('historical', 'SUCCESS', docs, '2026-12-13T09:00:00.000Z'),
      ],
      git: gitFor(line, (args) => {
        seen.push(args)
        return 'M\tapps/api/src/a.ts\n'
      }),
      statuses: ['SUCCESS'],
    })
    const result = await deploy.run('deploy')

    assert.equal(result.action, 'deploy')
    assert.equal(result.sha, docs)
    assert.deepEqual(seen[0].slice(-2), [base, docs])
    assert.equal(deploy.mutations(), 1)
  })

  test('after a queued older deployment becomes active, deploys the newer candidate', async () => {
    const deploy = harness({
      active: (phase) =>
        phase === 'SUCCESS'
          ? [deployment('old-live', 'SUCCESS', base, '2026-12-13T08:30:00.000Z')]
          : [deployment('live', 'SUCCESS', docs, '2026-12-13T09:00:00.000Z')],
      running: (phase) =>
        phase === 'initial'
          ? [deployment('queued-old', 'QUEUED', base, '2026-12-13T08:20:00.000Z')]
          : [],
      statuses: ['SUCCESS'],
      nameStatus: 'M\tapps/api/src/a.ts\n',
    })
    const result = await deploy.run('deploy')
    const polled = deploy.calls.find((call) =>
      String(call.body).includes('"id":"queued-old"'),
    )

    assert.ok(polled)
    assert.equal(result.action, 'deploy')
    assert.equal(result.sha, docs)
    assert.equal(deploy.mutations(), 1)
  })

  test('polls an in-progress deployment of the same SHA and does not mutate', async () => {
    const deploy = harness({
      running: () => [
        deployment('same', 'BUILDING', docs, '2026-12-13T09:00:00.000Z'),
      ],
      statuses: ['SUCCESS'],
    })
    const result = await deploy.run('deploy')

    assert.equal(result.action, 'adopt')
    assert.equal(result.deploymentId, 'same')
    assert.equal(result.exitCode, 0)
    assert.equal(deploy.mutations(), 0)
  })

  test('after an older deployment finishes, deploys only the changes still pending', async () => {
    const deploy = harness({
      running: (phase) =>
        phase === 'initial'
          ? [deployment('migrate', 'DEPLOYING', apiCommit, '2026-12-13T08:10:00.000Z')]
          : [],
      successes: (phase) =>
        phase === 'SUCCESS'
          ? [deployment('migrated', 'SUCCESS', apiCommit, '2026-12-13T08:20:00.000Z')]
          : [deployment('live', 'SUCCESS', base, '2026-12-13T08:00:00.000Z')],
      statuses: ['SUCCESS'],
      nameStatus: 'M\tdocs/deployment.md\n',
    })
    const result = await deploy.run('deploy')
    const polled = deploy.calls.find((call) =>
      String(call.body).includes('"id":"migrate"'),
    )

    assert.ok(polled)
    assert.equal(result.reason, 'no-watched-changes')
    assert.equal(deploy.mutations(), 0)
  })

  test('does not deploy an older SHA once a newer deployment has succeeded', async () => {
    const deploy = harness({
      candidate: apiCommit,
      running: (phase) =>
        phase === 'initial'
          ? [deployment('newer', 'BUILDING', docs, '2026-12-13T09:00:00.000Z')]
          : [],
      successes: (phase) =>
        phase === 'SUCCESS'
          ? [deployment('shipped', 'SUCCESS', docs, '2026-12-13T09:05:00.000Z')]
          : [deployment('live', 'SUCCESS', base, '2026-12-13T08:00:00.000Z')],
      statuses: ['SUCCESS'],
    })
    const result = await deploy.run('deploy')
    const polled = deploy.calls.find((call) =>
      String(call.body).includes('"id":"newer"'),
    )

    assert.ok(polled)
    assert.equal(result.reason, 'obsolete')
    assert.equal(deploy.mutations(), 0)
  })

  test('times out a non-terminal deployment and does not send a second mutation', async () => {
    const deploy = harness({
      statuses: ['BUILDING'],
      pollTimeoutMs: 25,
      pollIntervalMs: 10,
    })
    const result = await deploy.run('deploy')

    assert.equal(result.reason, 'timeout')
    assert.equal(result.exitCode, 1)
    assert.equal(deploy.mutations(), 1)
  })

  test('recovers a deployment after an ambiguous mutation and does not retry it', async () => {
    const thrown = harness({
      mutation: 'throw',
      running: (phase) =>
        phase === 'created'
          ? [deployment('recovered', 'BUILDING', docs, '2026-12-13T09:00:00.000Z')]
          : [],
      statuses: ['SUCCESS'],
    })
    const recovered = await thrown.run('deploy')

    assert.equal(recovered.action, 'adopt')
    assert.equal(recovered.deploymentId, 'recovered')
    assert.equal(recovered.exitCode, 0)
    assert.equal(thrown.mutations(), 1)

    const empty = harness({ mutation: 'errors' })
    const ambiguous = await empty.run('deploy')

    assert.equal(ambiguous.reason, 'mutation-ambiguous')
    assert.equal(empty.mutations(), 1)
    assert.equal(JSON.stringify(ambiguous).includes('project-token-secret'), false)
  })

  test('summaries cannot carry the project token', () => {
    assert.deepEqual(
      summarize({
        action: 'skip',
        reason: 'disabled',
        token: 'project-token-secret',
        body: { errors: ['project-token-secret'] },
      }),
      { action: 'skip', reason: 'disabled' },
    )
  })
})

describe('workflow wiring', () => {
  const workflow = readFileSync(
    new URL('../.github/workflows/deploy-railway.yml', import.meta.url),
    'utf8',
  )

  test('stays off unless MELOFUSE_RAILWAY_DEPLOY_ENABLED is true, and only after CI on main', () => {
    assert.match(workflow, /vars\.MELOFUSE_RAILWAY_DEPLOY_ENABLED == 'true'/)
    assert.match(workflow, /github\.event\.workflow_run\.conclusion == 'success'/)
    assert.match(workflow, /github\.event\.workflow_run\.event == 'push'/)
    assert.match(workflow, /github\.event\.workflow_run\.head_branch == 'main'/)
    assert.match(workflow, /workflow_dispatch:/)
    assert.match(workflow, /node scripts\/railway-deploy\.mjs guard/)
    assert.match(workflow, /node scripts\/railway-deploy\.mjs deploy/)
  })

  test('pins actions, keeps least privilege, and isolates the project token', () => {
    assert.match(workflow, /permissions:\n {2}contents: read\n {2}actions: read/)
    assert.match(
      workflow,
      /actions\/checkout@3d3c42e5aac5ba805825da76410c181273ba90b1 # v7\.0\.1/,
    )
    assert.match(workflow, /persist-credentials: false/)
    assert.match(workflow, /fetch-depth: 0/)
    assert.match(workflow, /cancel-in-progress: false/)
    assert.match(workflow, /group: deploy-railway-\$\{\{ matrix\.service \}\}/)
    assert.match(workflow, /timeout-minutes: 45/)
    assert.doesNotMatch(workflow, /pull_request_target/)
    assert.doesNotMatch(workflow, /railway up/)
    assert.doesNotMatch(workflow, /checkSuites/)

    const reconcile = workflow.split('name: Reconcile the service')[1]
    const guard = workflow.split('name: Guard the candidate')[1].split(
      'name: Reconcile the service',
    )[0]

    assert.equal(guard.includes('RAILWAY_TOKEN'), false)
    assert.equal(reconcile.includes('secrets.MELOFUSE_RAILWAY_TOKEN'), true)
    assert.equal(workflow.match(/secrets\.MELOFUSE_RAILWAY_TOKEN/g).length, 1)
  })

  test('reads only Melofuse-scoped variables and secrets', () => {
    assert.doesNotMatch(workflow, /(?:vars|secrets)\.RAILWAY_/)

    for (const name of [
      'PROJECT_ID',
      'ENVIRONMENT_ID',
      'API_SERVICE_ID',
      'AI_SERVICE_ID',
    ]) {
      assert.ok(workflow.includes(`vars.MELOFUSE_RAILWAY_${name}`))
    }
  })

  test('keeps the web deploy off unless MELOFUSE_WEB_DEPLOY_ENABLED is true', () => {
    const web = readFileSync(
      new URL('../.github/workflows/deploy-web.yml', import.meta.url),
      'utf8',
    )

    assert.match(
      web,
      /if: >\n {6}vars\.MELOFUSE_WEB_DEPLOY_ENABLED == 'true' &&\n {6}github\.event\.workflow_run\.conclusion == 'success' &&/,
    )
  })
})
