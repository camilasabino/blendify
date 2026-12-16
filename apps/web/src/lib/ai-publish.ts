import type { PublishAiPlaylistRequest } from '@melofuse/contracts'
import {
  api,
  ApiError,
  type AiSessionAccess,
  type AiSessionState,
} from '@/lib/api'
import { classifySaveFailure } from '@/lib/spotify-save-failure'

const RECONCILE_DELAYS_MS = [1_000, 2_000, 4_000, 8_000] as const
const RECONCILE_TIMEOUT_MS = 60_000

export class AiPublishOutcomeUnknownError extends Error {
  constructor() {
    super('Create with AI publish outcome unknown')
    this.name = 'AiPublishOutcomeUnknownError'
  }
}

function mayHaveStartedPublishing(error: unknown): boolean {
  if (error instanceof ApiError && error.status < 500) {
    return false
  }
  return classifySaveFailure(error) === 'unknown'
}

function wait(ms: number): Promise<void> {
  return new Promise((resolve) => {
    window.setTimeout(resolve, ms)
  })
}

type CheckResult =
  | { kind: 'settled'; state: AiSessionState }
  | { kind: 'absent' }
  | { kind: 'gone' }
  | { kind: 'pending' }

async function check(access: AiSessionAccess): Promise<CheckResult> {
  try {
    const state = await api.getAiSession(access)
    const status = state.destination?.status
    if (status === 'published' || status === 'publish_incomplete') {
      return { kind: 'settled', state }
    }
    return status === 'publishing' ? { kind: 'pending' } : { kind: 'absent' }
  } catch (error) {
    const isGone =
      error instanceof ApiError && error.code === 'AI_SESSION_NOT_FOUND'
    return { kind: isGone ? 'gone' : 'pending' }
  }
}

async function reconcile(
  access: AiSessionAccess,
  cause: unknown,
): Promise<AiSessionState> {
  const deadline = Date.now() + RECONCILE_TIMEOUT_MS
  for (let attempt = 0; Date.now() < deadline; attempt += 1) {
    await wait(
      RECONCILE_DELAYS_MS[Math.min(attempt, RECONCILE_DELAYS_MS.length - 1)],
    )
    const result = await check(access)
    if (result.kind === 'settled') {
      return result.state
    }
    if (result.kind === 'absent') {
      throw cause
    }
    if (result.kind === 'gone') {
      break
    }
  }
  throw new AiPublishOutcomeUnknownError()
}

export async function publishAiPlaylist(
  access: AiSessionAccess,
  input: PublishAiPlaylistRequest,
): Promise<AiSessionState> {
  try {
    return await api.publishAiPlaylist(access, input)
  } catch (error) {
    if (!mayHaveStartedPublishing(error)) {
      throw error
    }
    return reconcile(access, error)
  }
}
