import { screen, waitFor } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import App from '@/App'
import {
  ACCEPTED_TERMS,
  jsonResponse,
  renderWithProviders,
  setAuthState,
  stubApi,
  testUser,
} from '@/test/app-harness'
import {
  AI_SESSION_ID,
  generatingAiSessionState,
  storeAiSession,
} from '@/test/ai-session-fixtures'

const CANCEL_ROUTE = `POST /api/ai/sessions/${AI_SESSION_ID}/cancel`
const LOGOUT_ROUTE = 'POST /api/auth/logout'
const STORAGE_KEY = 'melofuse.aiSession'

async function logOutDuringAiGeneration(
  cancel: Parameters<typeof stubApi>[0][string],
) {
  const user = userEvent.setup()
  setAuthState(testUser)
  storeAiSession()
  const stored = JSON.parse(sessionStorage.getItem(STORAGE_KEY) ?? '{}') as object
  sessionStorage.setItem(
    STORAGE_KEY,
    JSON.stringify({ ...stored, attemptId: 'attempt-1' }),
  )
  const { calls } = stubApi({
    'GET /api/auth/me': () =>
      jsonResponse({
        user: testUser,
        spotifyAccess: true,
        terms: ACCEPTED_TERMS,
      }),
    [`GET /api/ai/sessions/${AI_SESSION_ID}`]: () =>
      jsonResponse(generatingAiSessionState()),
    [CANCEL_ROUTE]: cancel,
    [LOGOUT_ROUTE]: () => jsonResponse({ ok: true }),
  })
  renderWithProviders(<App />, { route: '/create/ai' })
  await screen.findByRole('heading', { name: 'Melofusing your songs…' })

  await user.click(
    screen.getByRole('button', { name: `Account menu: ${testUser.displayName}` }),
  )
  await user.click(screen.getByRole('menuitem', { name: 'Log out' }))
  return calls
}

function writes(calls: Array<{ method: string; url: string }>) {
  return calls
    .filter((call) => call.method === 'POST')
    .map((call) => `POST ${call.url}`)
}

describe('logout during a Create with AI generation', () => {
  afterEach(() => {
    sessionStorage.clear()
    vi.unstubAllGlobals()
  })

  it.each([
    ['succeeds', () => new Response(null, { status: 204 })],
    ['fails', () => Promise.reject(new TypeError('offline'))],
    ['is refused', () => jsonResponse({ code: 'INTERNAL_ERROR' }, 500)],
  ])(
    'cancels the attempt before logging out when the cancellation %s',
    async (_label, respond) => {
      const calls = await logOutDuringAiGeneration(respond)

      await waitFor(() =>
        expect(writes(calls)).toEqual([CANCEL_ROUTE, LOGOUT_ROUTE]),
      )
    },
  )

  it('still logs out when the cancellation never answers', async () => {
    const timeout = vi
      .spyOn(AbortSignal, 'timeout')
      .mockImplementation(() => {
        const controller = new AbortController()
        setTimeout(() => controller.abort(), 20)
        return controller.signal
      })

    const calls = await logOutDuringAiGeneration(
      (_call, signal) =>
        new Promise<Response>((_resolve, reject) => {
          signal?.addEventListener('abort', () =>
            reject(new DOMException('aborted', 'AbortError')),
          )
        }),
    )

    await waitFor(() => expect(writes(calls)).toContain(LOGOUT_ROUTE))
    expect(timeout).toHaveBeenCalledWith(3_000)
    timeout.mockRestore()
  })
})
