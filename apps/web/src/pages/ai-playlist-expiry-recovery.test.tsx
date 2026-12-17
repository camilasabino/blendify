import { act, screen, waitFor } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import type { AiSessionDestinationDto } from '@melofuse/contracts'
import {
  jsonResponse,
  renderWithProviders,
  setAuthState,
  stubApi,
  testUser,
  type FetchCall,
} from '@/test/app-harness'
import {
  AI_PROMPT,
  AI_SESSION_ID,
  aiGeneration,
  createdAiSession,
  generatedAiSessionState,
  reviewedAiSessionState,
  storeAiSession,
} from '@/test/ai-session-fixtures'
import { AiPlaylistPage } from './ai-playlist-page'

vi.mock('@/lib/persist-to-library-preference', () => ({
  readPersistToLibraryPreference: () => true,
  writePersistToLibraryPreference: vi.fn(),
}))

const SESSION_ROUTE = `GET /api/ai/sessions/${AI_SESSION_ID}`
const PUBLISH_ROUTE = `POST /api/ai/sessions/${AI_SESSION_ID}/publish`
const CREATE_ROUTE = 'POST /api/ai/sessions'
const NEW_SESSION_ID = 'new-session-id'
const SUGGESTED_TITLE = 'Melofuse · Mix · Radiohead + Interpol'
const RECONCILE_TIMEOUT = { timeout: 6_000 }
const TEST_TIMEOUT_MS = 15_000

const published: AiSessionDestinationDto = {
  status: 'published',
  spotifyUrl: 'https://open.spotify.com/playlist/p1',
  savedToLibrary: true,
  spotifyId: 'playlist-1',
  coverUploadFailed: false,
}

function stateWith(
  destination: AiSessionDestinationDto | null,
  expiresAt?: string,
) {
  const state = generatedAiSessionState(aiGeneration(), destination)
  return expiresAt ? { ...state, expiresAt } : state
}

function sessionNotFound() {
  return jsonResponse(
    { statusCode: 404, code: 'AI_SESSION_NOT_FOUND', message: 'gone' },
    404,
  )
}

function deferredResponse() {
  let resolve: (response: Response) => void = () => undefined
  const promise = new Promise<Response>((settle) => {
    resolve = settle
  })
  return { promise, resolve }
}

function connectionLost(): Promise<Response> {
  return Promise.reject(new TypeError('Failed to fetch'))
}

function runOutSessionTime() {
  const later = Date.now() + 60 * 60_000
  vi.spyOn(Date, 'now').mockReturnValue(later)
  act(() => {
    window.dispatchEvent(new Event('focus'))
  })
}

function inTenMinutes(): string {
  return new Date(Date.now() + 10 * 60_000).toISOString()
}

function storedSessionId(): string | null {
  const raw = sessionStorage.getItem('melofuse.aiSession')
  return raw ? (JSON.parse(raw) as { sessionId: string }).sessionId : null
}

function publishCalls(calls: FetchCall[]) {
  return calls.filter((call) => call.url.endsWith('/publish'))
}

async function renderGenerated(
  routes: Parameters<typeof stubApi>[0],
  initial = stateWith(null, inTenMinutes()),
) {
  storeAiSession()
  let loaded = false
  const sessionHandler = routes[SESSION_ROUTE]
  const stub = stubApi({
    ...routes,
    [SESSION_ROUTE]: (call, signal) => {
      if (loaded && sessionHandler) {
        return sessionHandler(call, signal)
      }
      loaded = true
      return jsonResponse(initial)
    },
  })
  renderWithProviders(<AiPlaylistPage />, { route: '/create/ai' })
  await screen.findByRole('heading', { name: SUGGESTED_TITLE })
  return stub
}

function newSessionRoutes() {
  return {
    [CREATE_ROUTE]: () =>
      jsonResponse({ ...createdAiSession(), sessionId: NEW_SESSION_ID }),
    [`GET /api/ai/sessions/${NEW_SESSION_ID}`]: () =>
      jsonResponse({ ...reviewedAiSessionState(), sessionId: NEW_SESSION_ID }),
  }
}

beforeEach(() => {
  sessionStorage.clear()
  setAuthState(testUser)
})

afterEach(() => {
  sessionStorage.clear()
  vi.unstubAllGlobals()
  vi.restoreAllMocks()
})

describe('Create with AI: Edit request after expiry', () => {
  it('resumes the same prompt in a new session without touching the expired one', async () => {
    const user = userEvent.setup()
    const { calls } = await renderGenerated(
      newSessionRoutes(),
      stateWith(null, new Date(Date.now() - 1_000).toISOString()),
    )
    expect(screen.getByRole('button', { name: 'Save to Spotify' })).toBeDisabled()
    const callsBeforeEditing = calls.length

    await user.click(screen.getByRole('button', { name: 'Edit request' }))
    expect(screen.getByRole('textbox', { name: 'Playlist request' })).toHaveValue(
      AI_PROMPT,
    )
    await user.click(screen.getByRole('button', { name: 'Review request' }))

    await waitFor(() => expect(storedSessionId()).toBe(NEW_SESSION_ID))
    const resumed = calls.slice(callsBeforeEditing)
    expect(resumed[0]).toEqual({
      url: '/api/ai/sessions',
      method: 'POST',
      body: { prompt: AI_PROMPT },
    })
    expect(
      resumed.filter((call) => call.url.includes(`/sessions/${AI_SESSION_ID}`)),
    ).toEqual([])
    expect(screen.queryByText(/This session expired/)).toBeNull()
  })

  it('keeps the new session when a request from the old one fails late with not found', async () => {
    const user = userEvent.setup()
    const lateSave = deferredResponse()
    const { calls } = await renderGenerated({
      ...newSessionRoutes(),
      [PUBLISH_ROUTE]: () => lateSave.promise,
    })

    await user.click(screen.getByRole('button', { name: 'Save to Spotify' }))
    await waitFor(() => expect(publishCalls(calls)).toHaveLength(1))
    await user.click(screen.getByRole('button', { name: 'Edit request' }))
    await user.click(screen.getByRole('button', { name: 'Review request' }))
    await waitFor(() => expect(storedSessionId()).toBe(NEW_SESSION_ID))

    await act(async () => {
      lateSave.resolve(sessionNotFound())
      await new Promise((resolve) => setTimeout(resolve, 100))
    })

    expect(storedSessionId()).toBe(NEW_SESSION_ID)
    expect(screen.queryByText(/This session expired/)).toBeNull()
  })
})

describe('Create with AI: save started before expiry', () => {
  it('shows the saved playlist when the response arrives after the time ran out', async () => {
    const user = userEvent.setup()
    const save = deferredResponse()
    const { calls } = await renderGenerated({
      [PUBLISH_ROUTE]: () => save.promise,
    })

    await user.click(screen.getByRole('button', { name: 'Save to Spotify' }))
    await waitFor(() => expect(publishCalls(calls)).toHaveLength(1))
    runOutSessionTime()
    expect(screen.queryByText(/can no longer be saved/)).toBeNull()

    save.resolve(jsonResponse(stateWith(published)))

    expect(
      await screen.findByRole('heading', { name: 'Saved to Spotify' }),
    ).toBeVisible()
    expect(screen.queryByText(/has expired/)).toBeNull()
  })

  it(
    'recovers the saved playlist from the session when the response is lost',
    async () => {
      const user = userEvent.setup()
      const { calls } = await renderGenerated({
        [PUBLISH_ROUTE]: connectionLost,
        [SESSION_ROUTE]: () => jsonResponse(stateWith(published)),
      })

      await user.click(screen.getByRole('button', { name: 'Save to Spotify' }))

      expect(
        await screen.findByRole(
          'heading',
          { name: 'Saved to Spotify' },
          RECONCILE_TIMEOUT,
        ),
      ).toBeVisible()
      expect(publishCalls(calls)).toHaveLength(1)
    },
    TEST_TIMEOUT_MS,
  )

  it(
    'keeps checking while the server is still publishing',
    async () => {
      const user = userEvent.setup()
      const states = [
        stateWith({ status: 'publishing' }),
        stateWith(published),
      ]
      const { calls } = await renderGenerated({
        [PUBLISH_ROUTE]: () =>
          Promise.resolve(new Response('Gateway Timeout', { status: 504 })),
        [SESSION_ROUTE]: () =>
          jsonResponse(states.length > 1 ? states.shift() : states[0]),
      })

      await user.click(screen.getByRole('button', { name: 'Save to Spotify' }))

      expect(
        await screen.findByRole(
          'heading',
          { name: 'Saved to Spotify' },
          RECONCILE_TIMEOUT,
        ),
      ).toBeVisible()
      expect(publishCalls(calls)).toHaveLength(1)
    },
    TEST_TIMEOUT_MS,
  )

  it(
    'offers to retry when the session confirms nothing was started',
    async () => {
      const user = userEvent.setup()
      await renderGenerated({
        [PUBLISH_ROUTE]: connectionLost,
        [SESSION_ROUTE]: () => jsonResponse(stateWith(null, inTenMinutes())),
      })

      await user.click(screen.getByRole('button', { name: 'Save to Spotify' }))

      expect(
        await screen.findByText(
          'We couldn’t save the playlist to Spotify. Try again.',
          {},
          RECONCILE_TIMEOUT,
        ),
      ).toBeVisible()
      expect(screen.getByRole('button', { name: 'Save to Spotify' })).toBeEnabled()
    },
    TEST_TIMEOUT_MS,
  )

  it(
    'says the outcome is unknown, and stays on the playlist, when the session is gone before it can check',
    async () => {
      const user = userEvent.setup()
      const { calls } = await renderGenerated({
        [PUBLISH_ROUTE]: connectionLost,
        [SESSION_ROUTE]: sessionNotFound,
      })

      await user.click(screen.getByRole('button', { name: 'Save to Spotify' }))
      await waitFor(() => expect(publishCalls(calls)).toHaveLength(1))
      runOutSessionTime()

      expect(
        await screen.findByText(
          'We couldn’t confirm whether the playlist was saved. Check your Spotify account: it may already be there.',
          {},
          RECONCILE_TIMEOUT,
        ),
      ).toBeVisible()
      expect(screen.getByRole('heading', { name: SUGGESTED_TITLE })).toBeVisible()
      expect(screen.getByRole('tab', { name: 'Listen here' })).toBeVisible()
      expect(screen.getByRole('button', { name: 'Save to Spotify' })).toBeDisabled()
      expect(screen.queryByRole('textbox', { name: 'Playlist request' })).toBeNull()
    },
    TEST_TIMEOUT_MS,
  )
})
