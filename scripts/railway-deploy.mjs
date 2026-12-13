import { execFile } from 'node:child_process'
import { fileURLToPath } from 'node:url'
import { promisify } from 'node:util'

import {
  DEPLOY_POLL_INTERVAL_MS,
  DEPLOY_POLL_TIMEOUT_MS,
  IN_PROGRESS_PAGE_SIZE,
  IN_PROGRESS_STATUSES,
  SERVICES,
  SUCCESS_PAGE_SIZE,
  commitHashOf,
  deploymentEnabled,
  isFullSha,
  parseCiRuns,
  parseGraphql,
  pathsFromNameStatus,
  planDeployment,
  pollDeployment,
  recoverDeployment,
  relationshipOf,
  selectBaseline,
} from './railway-deploy-plan.mjs'

const execFileAsync = promisify(execFile)

export const RAILWAY_API = 'https://backboard.railway.com/graphql/v2'
export const GITHUB_API = 'https://api.github.com'

const REPOSITORY = /^[A-Za-z0-9_.-]+\/[A-Za-z0-9_.-]+$/
const LOG_KEYS = [
  'service',
  'action',
  'reason',
  'sha',
  'deploymentId',
  'status',
  'command',
]

const LIST_QUERY = `query Deployments($input: DeploymentListInput!, $first: Int) {
  deployments(input: $input, first: $first) {
    edges { node { id status createdAt meta } }
  }
}`

const ACTIVE_QUERY = `query ActiveDeployments($serviceId: String!, $environmentId: String!) {
  serviceInstance(serviceId: $serviceId, environmentId: $environmentId) {
    activeDeployments { id status meta }
  }
}`

const STATUS_QUERY = `query Deployment($id: String!) {
  deployment(id: $id) { id status }
}`

const DEPLOY_MUTATION = `mutation Deploy($serviceId: String!, $environmentId: String!, $commitSha: String!) {
  serviceInstanceDeployV2(
    serviceId: $serviceId
    environmentId: $environmentId
    commitSha: $commitSha
  )
}`

export function summarize(event) {
  const summary = {}

  for (const key of LOG_KEYS) {
    if (event[key] !== undefined) {
      summary[key] = event[key]
    }
  }

  return summary
}

function finish(event) {
  const action = event.action
  const succeeded =
    action === 'skip' ||
    action === 'ready' ||
    ((action === 'deploy' || action === 'adopt') && event.status === 'SUCCESS')

  return { ...event, exitCode: succeeded ? 0 : 1 }
}

function plain(value) {
  return typeof value === 'string' && value !== '' && value === value.trim()
}

function serviceId(env, service) {
  if (service === 'api') {
    return env.RAILWAY_API_SERVICE_ID
  }

  if (service === 'ai') {
    return env.RAILWAY_AI_SERVICE_ID
  }

  return undefined
}

async function cliGit(args) {
  const env = { ...process.env }
  delete env.RAILWAY_TOKEN

  try {
    const { stdout } = await execFileAsync('git', args, {
      encoding: 'utf8',
      maxBuffer: 10 * 1024 * 1024,
      timeout: 30_000,
      env,
    })

    return { code: 0, stdout }
  } catch (error) {
    const code = typeof error.code === 'number' ? error.code : 128
    const stdout = typeof error.stdout === 'string' ? error.stdout : ''

    return { code, stdout }
  }
}

async function gitAncestor(git, ancestor, descendant) {
  const result = await git([
    'merge-base',
    '--is-ancestor',
    ancestor,
    descendant,
  ])

  if (result.code === 0) {
    return true
  }

  if (result.code === 1) {
    return false
  }

  return null
}

async function readCi(fetchImpl, env, sha) {
  if (!plain(env.GITHUB_TOKEN) || !REPOSITORY.test(env.GITHUB_REPOSITORY ?? '')) {
    return { ok: false, reason: 'github-error' }
  }

  const url =
    `${GITHUB_API}/repos/${env.GITHUB_REPOSITORY}/actions/workflows/ci.yml/runs` +
    `?head_sha=${sha}&per_page=20`
  let response

  try {
    response = await fetchImpl(url, {
      headers: {
        Accept: 'application/vnd.github+json',
        Authorization: `Bearer ${env.GITHUB_TOKEN}`,
        'X-GitHub-Api-Version': '2022-11-28',
        'User-Agent': 'blendify-railway-deploy',
      },
    })
  } catch {
    return { ok: false, reason: 'github-error' }
  }

  let body = null

  try {
    body = await response.json()
  } catch {
    body = null
  }

  return parseCiRuns(response.status, body, sha)
}

async function railway(fetchImpl, env, query, variables, requestTimeoutMs) {
  let response

  try {
    response = await fetchImpl(RAILWAY_API, {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        'Project-Access-Token': env.RAILWAY_TOKEN,
      },
      body: JSON.stringify({ query, variables }),
      signal: AbortSignal.timeout(requestTimeoutMs),
    })
  } catch {
    return { ok: false, reason: 'network' }
  }

  let body = null

  try {
    body = await response.json()
  } catch {
    body = null
  }

  return parseGraphql(response.status, body)
}

function deploymentNode(node) {
  if (!node || typeof node.id !== 'string' || typeof node.status !== 'string') {
    return null
  }

  return {
    id: node.id,
    status: node.status,
    createdAt: node.createdAt,
    meta: node.meta,
    sha: commitHashOf(node.meta),
  }
}

function nodesFrom(data) {
  const edges = data?.deployments?.edges

  if (!Array.isArray(edges)) {
    return null
  }

  const nodes = []

  for (const edge of edges) {
    const node = deploymentNode(edge?.node)

    if (!node) {
      return null
    }

    nodes.push(node)
  }

  return nodes
}

function activeFrom(data) {
  const active = data?.serviceInstance?.activeDeployments

  if (!Array.isArray(active)) {
    return null
  }

  const nodes = []

  for (const item of active) {
    const node = deploymentNode(item)

    if (!node) {
      return null
    }

    nodes.push(node)
  }

  return nodes
}

async function listDeployments(io, env, ids, statuses, first) {
  const parsed = await railway(
    io.fetch,
    env,
    LIST_QUERY,
    {
      input: {
        projectId: ids.projectId,
        environmentId: ids.environmentId,
        serviceId: ids.serviceId,
        status: { in: statuses },
      },
      first,
    },
    io.requestTimeoutMs,
  )

  if (!parsed.ok) {
    return parsed
  }

  const nodes = nodesFrom(parsed.data)

  if (!nodes) {
    return { ok: false, reason: 'malformed' }
  }

  return { ok: true, nodes }
}

async function readActive(io, env, ids) {
  const parsed = await railway(
    io.fetch,
    env,
    ACTIVE_QUERY,
    {
      serviceId: ids.serviceId,
      environmentId: ids.environmentId,
    },
    io.requestTimeoutMs,
  )

  if (!parsed.ok) {
    return parsed
  }

  const nodes = activeFrom(parsed.data)

  if (!nodes) {
    return { ok: false, reason: 'malformed' }
  }

  return { ok: true, nodes }
}

async function loadState(io, env, ids) {
  const active = await readActive(io, env, ids)

  if (!active.ok) {
    return active
  }

  const successes = await listDeployments(
    io,
    env,
    ids,
    ['SUCCESS'],
    SUCCESS_PAGE_SIZE,
  )

  if (!successes.ok) {
    return successes
  }

  const running = await listDeployments(
    io,
    env,
    ids,
    IN_PROGRESS_STATUSES,
    IN_PROGRESS_PAGE_SIZE,
  )

  if (!running.ok) {
    return running
  }

  const byId = new Map()

  for (const node of [...successes.nodes, ...running.nodes]) {
    byId.set(node.id, node)
  }

  return { ok: true, active: active.nodes, deployments: [...byId.values()] }
}

async function ancestryOf(git, shas) {
  const unique = [...new Set(shas.filter((sha) => isFullSha(sha)))]
  const known = new Map()

  for (const ancestor of unique) {
    for (const descendant of unique) {
      const key = `${ancestor}\0${descendant}`

      if (ancestor === descendant) {
        known.set(key, true)
        continue
      }

      known.set(key, await gitAncestor(git, ancestor, descendant))
    }
  }

  return (ancestor, descendant) => known.get(`${ancestor}\0${descendant}`) ?? null
}

async function decide(io, env, ids, candidateSha) {
  const state = await loadState(io, env, ids)

  if (!state.ok) {
    return {
      action: 'refuse',
      reason: state.reason === 'graphql' ? 'graphql' : 'railway-error',
    }
  }

  const baseline = selectBaseline(state.active)
  const inProgress = state.deployments.filter((node) =>
    IN_PROGRESS_STATUSES.includes(node.status),
  )
  const isAncestor = await ancestryOf(io.git, [
    candidateSha,
    baseline.status === 'known' ? baseline.sha : null,
    ...inProgress.map((node) => node.sha),
  ])
  const relationship =
    baseline.status === 'known'
      ? relationshipOf(baseline.sha, candidateSha, isAncestor)
      : 'unknown'
  let changedFiles = null

  if (relationship === 'descendant') {
    const diff = await io.git([
      'diff',
      '--no-ext-diff',
      '--name-status',
      '--find-renames',
      baseline.sha,
      candidateSha,
    ])

    changedFiles = diff.code === 0 ? pathsFromNameStatus(diff.stdout) : null
  }

  return planDeployment({
    enabled: true,
    service: env.RAILWAY_SERVICE,
    candidateSha,
    onMain: true,
    ci: 'success',
    baseline,
    relationship,
    changedFiles,
    inProgress,
    isAncestor,
  })
}

async function readDeployment(io, env, id) {
  const parsed = await railway(
    io.fetch,
    env,
    STATUS_QUERY,
    { id },
    io.requestTimeoutMs,
  )

  if (!parsed.ok) {
    return parsed
  }

  const status = parsed.data.deployment?.status

  if (typeof status !== 'string') {
    return { ok: false, reason: 'malformed' }
  }

  return { ok: true, status }
}

async function poll(io, env, deploymentId) {
  return pollDeployment({
    readStatus: () => readDeployment(io, env, deploymentId),
    sleep: io.sleep,
    now: io.now,
    timeoutMs: io.pollTimeoutMs,
    intervalMs: io.pollIntervalMs,
  })
}

function fromPoll(service, sha, action, deploymentId, polled) {
  if (polled.ok) {
    return finish({
      service,
      action,
      reason: action === 'adopt' ? 'already-in-progress' : 'pending-changes',
      sha,
      deploymentId,
      status: 'SUCCESS',
    })
  }

  return finish({
    service,
    action: 'refuse',
    reason: polled.reason,
    sha,
    deploymentId,
    status: polled.status,
  })
}

async function mutate(io, env, ids, sha) {
  const parsed = await railway(
    io.fetch,
    env,
    DEPLOY_MUTATION,
    {
      serviceId: ids.serviceId,
      environmentId: ids.environmentId,
      commitSha: sha,
    },
    io.requestTimeoutMs,
  )

  if (!parsed.ok) {
    return parsed
  }

  const id = parsed.data.serviceInstanceDeployV2

  if (typeof id !== 'string' || id === '') {
    return { ok: false, reason: 'malformed' }
  }

  return { ok: true, id }
}

async function reconcile(io, env, ids, service, sha) {
  let waits = 0
  let mutated = false

  for (;;) {
    const decision = await decide(io, env, ids, sha)

    if (decision.action === 'skip' || decision.action === 'refuse') {
      return decision.exitCode === undefined
        ? finish({ service, sha, ...decision })
        : decision
    }

    if (decision.action === 'wait') {
      if (waits >= 3) {
        return finish({
          service,
          action: 'refuse',
          reason: 'wait-limit',
          sha,
          deploymentId: decision.deploymentId,
        })
      }

      waits += 1
      const polled = await poll(io, env, decision.deploymentId)

      if (!polled.ok && polled.reason !== 'terminal') {
        return fromPoll(service, sha, 'wait', decision.deploymentId, polled)
      }

      continue
    }

    if (decision.action === 'adopt') {
      return fromPoll(
        service,
        sha,
        'adopt',
        decision.deploymentId,
        await poll(io, env, decision.deploymentId),
      )
    }

    if (mutated) {
      return finish({
        service,
        action: 'refuse',
        reason: 'mutation-not-retried',
        sha,
      })
    }

    mutated = true
    const sent = await mutate(io, env, ids, sha)

    if (!sent.ok) {
      const again = await loadState(io, env, ids)

      if (!again.ok) {
        return finish({
          service,
          action: 'refuse',
          reason: 'mutation-ambiguous',
          sha,
        })
      }

      const recovered = recoverDeployment(sha, again.deployments)

      if (recovered.action !== 'adopt') {
        return finish({
          service,
          action: 'refuse',
          reason: 'mutation-ambiguous',
          sha,
        })
      }

      return fromPoll(
        service,
        sha,
        'adopt',
        recovered.deploymentId,
        await poll(io, env, recovered.deploymentId),
      )
    }

    return fromPoll(
      service,
      sha,
      'deploy',
      sent.id,
      await poll(io, env, sent.id),
    )
  }
}

export async function runRailwayDeploy(io) {
  const env = io.env ?? {}
  const service = env.RAILWAY_SERVICE
  const sha = env.CANDIDATE_SHA

  if (!deploymentEnabled(env.RAILWAY_DEPLOY_ENABLED)) {
    return finish({
      service,
      action: 'skip',
      reason: 'disabled',
      command: io.command,
    })
  }

  if (!SERVICES[service] || !isFullSha(sha)) {
    return finish({
      service,
      action: 'refuse',
      reason: 'invalid-input',
      command: io.command,
    })
  }

  const onMain = await gitAncestor(io.git, sha, 'origin/main')

  if (onMain === null) {
    return finish({
      service,
      action: 'refuse',
      reason: 'history-unknown',
      sha,
    })
  }

  if (!onMain) {
    return finish({
      service,
      action: 'refuse',
      reason: 'not-on-main',
      sha,
    })
  }

  const ci = await readCi(io.fetch, env, sha)

  if (!ci.ok) {
    return finish({ service, action: 'refuse', reason: 'github-error', sha })
  }

  if (!ci.success) {
    return finish({ service, action: 'refuse', reason: 'ci-not-green', sha })
  }

  if (io.command === 'guard') {
    return finish({ service, action: 'ready', reason: 'ci-green', sha })
  }

  if (io.command !== 'deploy') {
    return finish({ service, action: 'refuse', reason: 'invalid-command', sha })
  }

  const ids = {
    projectId: env.RAILWAY_PROJECT_ID,
    environmentId: env.RAILWAY_ENVIRONMENT_ID,
    serviceId: serviceId(env, service),
  }

  if (
    !plain(env.RAILWAY_TOKEN) ||
    !plain(ids.projectId) ||
    !plain(ids.environmentId) ||
    !plain(ids.serviceId)
  ) {
    return finish({
      service,
      action: 'refuse',
      reason: 'railway-config',
      sha,
    })
  }

  return reconcile(io, env, ids, service, sha)
}

async function main() {
  const command = process.argv[2]

  try {
    const result = await runRailwayDeploy({
      command,
      env: process.env,
      fetch: globalThis.fetch,
      git: cliGit,
      sleep: (ms) => new Promise((resolve) => setTimeout(resolve, ms)),
      now: () => Date.now(),
      pollTimeoutMs: DEPLOY_POLL_TIMEOUT_MS,
      pollIntervalMs: DEPLOY_POLL_INTERVAL_MS,
      requestTimeoutMs: 30_000,
    })
    const line = JSON.stringify(summarize(result))

    if (result.exitCode === 0) {
      console.log(line)
    } else {
      console.error(line)
    }

    process.exit(result.exitCode)
  } catch {
    console.error(JSON.stringify({ action: 'refuse', reason: 'unexpected' }))
    process.exit(1)
  }
}

if (process.argv[1] === fileURLToPath(import.meta.url)) {
  main()
}
