import { act, screen } from '@testing-library/react'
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

const HOST_ERROR_PAGE = '<html><body><h1>Application failed to respond</h1></body></html>'

function hostErrorPage(status: number): Response {
  return new Response(HOST_ERROR_PAGE, {
    status,
    headers: { 'Content-Type': 'text/html' },
  })
}

function expectNoHostMarkup() {
  expect(document.body.textContent).not.toMatch(/Application failed to respond|<html/)
}

afterEach(() => {
  vi.unstubAllGlobals()
  vi.restoreAllMocks()
})

describe('API temporarily unavailable', () => {
  it('keeps the Library usable and offers a retry when the host answers 503', async () => {
    setAuthState(testUser, true, true)
    let available = false
    stubApi({
      'GET /api/playlists': () =>
        available
          ? jsonResponse({ playlists: [], total: 0, offset: 0, limit: 10 })
          : hostErrorPage(503),
    })
    const user = userEvent.setup()
    renderWithProviders(<App />, { route: '/library' })

    expect(await screen.findByText('Couldn’t load your library.')).toBeVisible()
    expectNoHostMarkup()

    available = true
    await user.click(screen.getByRole('button', { name: 'Try again' }))

    expect(await screen.findByText('No Melofusions yet')).toBeVisible()
  })

  it('says it cannot connect, instead of asking for terms, and recovers on retry', async () => {
    setAuthState(null, false, null, false, null)
    let available = false
    stubApi({
      'GET /api/auth/me': () =>
        available
          ? jsonResponse({ user: null, spotifyAccess: true, terms: ACCEPTED_TERMS })
          : hostErrorPage(502),
    })
    vi.useFakeTimers({ shouldAdvanceTime: true })
    renderWithProviders(<App />, { route: '/create' })

    await vi.advanceTimersByTimeAsync(10_000)

    expect(await screen.findByRole('heading', { name: 'We can’t connect right now' })).toBeVisible()
    expect(screen.queryByText('Accept the Terms of Use to continue')).toBeNull()
    expectNoHostMarkup()

    available = true
    await act(async () => {
      window.dispatchEvent(new Event('online'))
      await vi.advanceTimersByTimeAsync(1_000)
    })

    expect(
      await screen.findByRole('heading', { name: 'What are we fusing today?' }),
    ).toBeVisible()
    vi.useRealTimers()
  })

  it('retries on demand', async () => {
    setAuthState(null, false, null, false, null)
    let available = false
    stubApi({
      'GET /api/auth/me': () =>
        available
          ? jsonResponse({ user: null, spotifyAccess: true, terms: ACCEPTED_TERMS })
          : hostErrorPage(503),
    })
    vi.useFakeTimers({ shouldAdvanceTime: true })
    const user = userEvent.setup({ advanceTimers: vi.advanceTimersByTime })
    renderWithProviders(<App />, { route: '/create' })
    await vi.advanceTimersByTimeAsync(10_000)
    await screen.findByRole('heading', { name: 'We can’t connect right now' })

    available = true
    await user.click(screen.getByRole('button', { name: 'Try again' }))

    expect(
      await screen.findByRole('heading', { name: 'What are we fusing today?' }),
    ).toBeVisible()
    vi.useRealTimers()
  })
})
