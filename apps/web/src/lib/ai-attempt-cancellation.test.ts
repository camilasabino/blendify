import { stubApi, jsonResponse } from '@/test/app-harness'
import {
  AI_ACCESS_KEY,
  AI_PROMPT,
  AI_SESSION_ID,
} from '@/test/ai-session-fixtures'
import { cancelAiAttempt } from './ai-attempt-cancellation'
import type { StoredAiSession } from './ai-session-storage'

const CANCEL_ROUTE = `POST /api/ai/sessions/${AI_SESSION_ID}/cancel`

const session: StoredAiSession = {
  sessionId: AI_SESSION_ID,
  accessKey: AI_ACCESS_KEY,
  prompt: AI_PROMPT,
  playlistTitle: null,
  removedPositions: [],
  curatedResult: null,
  attemptId: 'attempt-1',
}

describe('cancelAiAttempt', () => {
  afterEach(() => vi.unstubAllGlobals())

  it.each([
    ['is refused', () => jsonResponse({ code: 'AI_SESSION_NOT_FOUND' }, 404)],
    ['cannot be sent', () => Promise.reject(new TypeError('offline'))],
  ])('never fails the caller when the request %s', async (_label, respond) => {
    const { calls } = stubApi({ [CANCEL_ROUTE]: respond })

    await expect(cancelAiAttempt(session)).resolves.toBeUndefined()
    expect(calls).toHaveLength(1)
  })

  it('stops waiting when its request is aborted', async () => {
    stubApi({
      [CANCEL_ROUTE]: (_call, signal) =>
        new Promise<Response>((_resolve, reject) => {
          signal?.addEventListener('abort', () =>
            reject(new DOMException('aborted', 'AbortError')),
          )
        }),
    })
    const controller = new AbortController()
    const cancelled = cancelAiAttempt(session, { signal: controller.signal })

    controller.abort()

    await expect(cancelled).resolves.toBeUndefined()
  })

  it('sends nothing without an attempt that may be running', async () => {
    const { calls } = stubApi({})

    await cancelAiAttempt(null)
    await cancelAiAttempt({ ...session, attemptId: null })

    expect(calls).toEqual([])
  })
})
