import { screen, waitFor, within } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { useLocation } from 'react-router-dom'
import App from '@/App'
import { api } from '@/lib/api'
import {
  jsonResponse,
  pendingNdjsonResponse,
  renderWithProviders,
  setAuthState,
  stubApi,
  testUser, ACCEPTED_TERMS } from '@/test/app-harness'
import { jazzPreview } from '@/test/playlist-fixtures'

function LocationProbe() {
  const location = useLocation()
  return <p data-testid="location">{location.pathname}</p>
}

function renderApp(route: string, options: { strict?: boolean } = {}) {
  return renderWithProviders(
    <>
      <App />
      <LocationProbe />
    </>,
    { route, ...options },
  )
}

function mainNav() {
  return screen.getByRole('navigation', { name: 'Main menu' })
}

function linkLabels(nav: HTMLElement) {
  return within(nav)
    .getAllByRole('link')
    .map((link) => link.textContent)
}

afterEach(() => {
  vi.unstubAllGlobals()
  vi.restoreAllMocks()
})

describe('auth bootstrap', () => {
  it('probes the session once even with several capability consumers', async () => {
    setAuthState(null, false)
    const { calls } = stubApi({
      'GET /api/auth/me': () => jsonResponse({ terms: ACCEPTED_TERMS, user: null }),
    })

    renderApp('/create/mix', { strict: true })

    expect(
      await screen.findByRole('heading', { name: 'What goes into your mix?' }),
    ).toBeVisible()
    await screen.findByRole('button', { name: 'Connect Spotify' })
    expect(calls.filter((call) => call.url === '/api/auth/me')).toHaveLength(1)
  })
})

describe('Landing', () => {
  beforeEach(() => {
    setAuthState(null)
    stubApi({})
  })

  it('sends Guests into the app home and offers Spotify as an alternative', async () => {
    renderApp('/')

    expect(
      await screen.findByRole('link', { name: 'Continue without Spotify' }),
    ).toHaveAttribute('href', '/create')
    expect(screen.queryByText(/Try Melofuse/i)).toBeNull()
    expect(
      screen.getAllByRole('button', { name: 'Connect Spotify' }).length,
    ).toBeGreaterThan(0)
  })

  it('keeps the Melofuse logo pointing at the landing page itself', async () => {
    renderApp('/')

    await screen.findByRole('link', { name: 'Continue without Spotify' })
    expect(screen.getByRole('link', { name: 'Melofuse' })).toHaveAttribute(
      'href',
      '/',
    )
  })
})

describe('Privacy Policy', () => {
  beforeEach(() => {
    setAuthState(null)
    stubApi({})
  })

  it('is public and linked from the footer', async () => {
    const user = userEvent.setup()
    renderApp('/')

    await user.click(await screen.findByRole('link', { name: 'Privacy' }))

    expect(
      await screen.findByRole('heading', { level: 1, name: 'Privacy Policy' }),
    ).toBeVisible()
    expect(screen.getByTestId('location')).toHaveTextContent('/privacy')
    expect(
      screen.getByRole('link', { name: 'Manage apps connected to Spotify' }),
    ).toHaveAttribute('href', 'https://www.spotify.com/account/apps/')
    expect(screen.getByText(/melofuse_session/)).toBeVisible()
    expect(
      screen.getByRole('link', { name: 'Email privacy@melofuse.app' }),
    ).toHaveAttribute('href', 'mailto:privacy@melofuse.app')
  })
})

describe('Guest routing', () => {
  beforeEach(() => {
    setAuthState(null)
    stubApi({})
  })

  it('opens Mix without Spotify', async () => {
    renderApp('/create/mix')

    expect(
      await screen.findByRole('heading', { name: 'What goes into your mix?' }),
    ).toBeVisible()
  })

  it('opens Discover without Spotify with Guest generation copy', async () => {
    renderApp('/create/discover')

    expect(
      await screen.findByRole('heading', {
        name: 'Start with a song or artist you love',
      }),
    ).toBeVisible()
    expect(screen.getByRole('heading', { name: 'Your recipe' })).toBeVisible()
    expect(
      screen.getByRole('button', { name: 'Create Fuselist' }),
    ).toBeInTheDocument()
    expect(screen.queryByText('Add a cover image')).toBeNull()
  })

  it('opens the app home at /create instead of redirecting to Mix', async () => {
    renderApp('/create')

    expect(
      await screen.findByRole('heading', {
        level: 1,
        name: 'What are we fusing today?',
      }),
    ).toBeVisible()
    expect(screen.getByTestId('location')).toHaveTextContent(/^\/create$/)
  })

  it.each([
    ['/library', 'Connect Spotify to use your Library.'],
    ['/stats', 'Connect Spotify to see your stats.'],
  ])('sends %s to the app home with a Spotify notice', async (route, notice) => {
    const user = userEvent.setup()
    renderApp(route)

    expect(
      await screen.findByRole('heading', {
        name: 'What are we fusing today?',
      }),
    ).toBeVisible()
    expect(screen.getByTestId('location')).toHaveTextContent(/^\/create$/)
    const status = screen.getByText(notice).closest('[role="status"]')
    expect(status).not.toBeNull()
    expect(
      within(status as HTMLElement).getByRole('button', {
        name: 'Connect Spotify',
      }),
    ).toBeVisible()

    await user.click(screen.getByRole('button', { name: 'Dismiss' }))
    expect(screen.queryByText(notice)).toBeNull()
  })

  it('shows Mix, Discover, Create with AI, and Connect Spotify only', async () => {
    renderApp('/create/mix')
    await screen.findByRole('heading', { name: 'What goes into your mix?' })

    expect(linkLabels(mainNav())).toEqual(['Create'])
    expect(
      linkLabels(screen.getByRole('navigation', { name: 'Create sections' })),
    ).toEqual(['Mix', 'Discover', 'Create with AI'])
    expect(screen.queryByRole('link', { name: 'Library' })).toBeNull()
    expect(screen.queryByRole('link', { name: 'Stats' })).toBeNull()
    expect(screen.queryByRole('button', { name: /Account menu/ })).toBeNull()
    expect(screen.queryByRole('button', { name: 'Preferences' })).toBeNull()
    expect(screen.getByRole('button', { name: 'Connect Spotify' })).toBeVisible()
  })

  it('opens Create with AI without a Spotify session', async () => {
    renderApp('/create/ai')

    expect(
      await screen.findByRole('heading', { name: 'What do you want to hear?' }),
    ).toBeVisible()
    expect(screen.getByTestId('location')).toHaveTextContent('/create/ai')
  })

  it('starts the existing OAuth flow from Connect Spotify', async () => {
    const user = userEvent.setup()
    const location = { href: 'http://localhost/create/mix' }
    vi.spyOn(window, 'location', 'get').mockReturnValue(
      location as unknown as Location,
    )
    renderApp('/create/mix')

    await user.click(
      await screen.findByRole('button', { name: 'Connect Spotify' }),
    )

    expect(location.href).toBe(api.loginUrl())
  })
})

describe('account deletion', () => {
  async function openConfirmation(
    routes: Parameters<typeof stubApi>[0] = {},
    route = '/library',
  ) {
    const user = userEvent.setup()
    const { calls } = stubApi(routes)
    renderApp(route)

    await user.click(
      await screen.findByRole('button', { name: 'Account menu: Camila' }),
    )
    await user.click(screen.getByRole('menuitem', {
        name: 'Disconnect Spotify and delete account…',
      }))
    await screen.findByRole('heading', {
      name: 'Disconnect Spotify and delete your Melofuse account?',
    })
    return { user, calls }
  }

  it('offers the action only while authenticated', async () => {
    setAuthState(null)
    stubApi({})
    renderApp('/create/mix')

    await screen.findByRole('button', { name: 'Connect Spotify' })
    expect(
      screen.queryByRole('button', { name: /Account menu/ }),
    ).not.toBeInTheDocument()
  })

  it('explains the consequences and leaves everything untouched on Cancel', async () => {
    setAuthState(testUser)
    const { user, calls } = await openConfirmation()

    expect(
      screen.getByText(/Your Spotify account and the playlists already saved there are not touched/),
    ).toBeVisible()

    await user.click(screen.getByRole('button', { name: 'Cancel' }))

    expect(
      screen.queryByRole('heading', { name: 'Disconnect Spotify and delete your Melofuse account?' }),
    ).not.toBeInTheDocument()
    expect(calls.filter((call) => call.url === '/api/account')).toHaveLength(0)
    expect(
      screen.getByRole('button', { name: 'Account menu: Camila' }),
    ).toBeVisible()
  })

  it('deletes the account once and returns the app to Guest mode', async () => {
    setAuthState(testUser)
    let resolveDelete: (() => void) | undefined
    const pending = new Promise<void>((resolve) => {
      resolveDelete = resolve
    })
    const { user, calls } = await openConfirmation({
      'DELETE /api/account': async () => {
        await pending
        return jsonResponse({ ok: true })
      },
    })

    const confirm = screen.getByRole('button', { name: 'Disconnect and delete' })
    await user.click(confirm)
    expect(confirm).toBeDisabled()
    await user.click(confirm)
    resolveDelete?.()

    expect(
      await screen.findByRole('button', { name: 'Connect Spotify' }),
    ).toBeVisible()
    const deleteCalls = calls.filter((call) => call.url === '/api/account')
    expect(deleteCalls).toHaveLength(1)
    expect(deleteCalls[0].method).toBe('DELETE')
    expect(deleteCalls[0].body).toBeUndefined()
    await waitFor(() =>
      expect(screen.getByTestId('location')).toHaveTextContent(/^\/create$/),
    )
    expect(screen.queryByText('Connect Spotify to use your Library.')).toBeNull()
    expect(screen.queryByRole('link', { name: 'Library' })).toBeNull()
    expect(screen.queryByRole('link', { name: 'Stats' })).toBeNull()
    expect(
      screen.queryByRole('button', { name: 'Account menu: Camila' }),
    ).toBeNull()
  })

  it('does not report a deletion it could not verify when the session expired', async () => {
    setAuthState(testUser)
    const { user, calls } = await openConfirmation({
      'DELETE /api/account': () =>
        jsonResponse(
          { statusCode: 401, code: 'UNAUTHORIZED', message: 'Unauthorized' },
          401,
        ),
    })

    await user.click(screen.getByRole('button', { name: 'Disconnect and delete' }))

    expect(await screen.findByRole('alert')).toHaveTextContent(
      'we couldn’t confirm that your account was deleted',
    )
    expect(screen.getByRole('button', { name: 'Sign in with Spotify' })).toBeVisible()
    expect(
      screen.queryByRole('button', { name: 'Disconnect and delete' }),
    ).toBeNull()
    expect(screen.getByTestId('location')).toHaveTextContent('/library')
    expect(calls.filter((call) => call.url === '/api/account')).toHaveLength(1)
  })

  it('signs in again from the expired-session notice instead of retrying blindly', async () => {
    setAuthState(testUser)
    const loginUrl = vi.spyOn(api, 'loginUrl').mockReturnValue('#sign-in')
    const { user, calls } = await openConfirmation({
      'DELETE /api/account': () =>
        jsonResponse(
          { statusCode: 401, code: 'UNAUTHORIZED', message: 'Unauthorized' },
          401,
        ),
    })
    await user.click(screen.getByRole('button', { name: 'Disconnect and delete' }))

    await user.click(
      await screen.findByRole('button', { name: 'Sign in with Spotify' }),
    )

    expect(loginUrl).toHaveBeenCalled()
    expect(calls.filter((call) => call.url === '/api/account')).toHaveLength(1)
  })

  it('returns to Guest mode only once the server confirms there is no session', async () => {
    setAuthState(testUser)
    const { user } = await openConfirmation({
      'DELETE /api/account': () =>
        jsonResponse(
          { statusCode: 401, code: 'UNAUTHORIZED', message: 'Unauthorized' },
          401,
        ),
      'GET /api/auth/me': () => jsonResponse({ terms: ACCEPTED_TERMS, user: null, spotifyAccess: true }),
    })
    await user.click(screen.getByRole('button', { name: 'Disconnect and delete' }))
    await screen.findByRole('button', { name: 'Sign in with Spotify' })

    await user.click(screen.getByRole('button', { name: 'Cancel' }))

    await waitFor(() =>
      expect(screen.queryByRole('button', { name: 'Account menu: Camila' })).toBeNull(),
    )
  })

  it('keeps the user signed in and reports the failure', async () => {
    setAuthState(testUser)
    let failDelete: (() => void) | undefined
    const pending = new Promise<void>((resolve) => {
      failDelete = resolve
    })
    const { user } = await openConfirmation({
      // Rejecting after the click settles is what a slow API looks like: the
      // route must not drift away from the Spotify-only page it started on.
      'DELETE /api/account': async () => {
        await pending
        return jsonResponse(
          { statusCode: 500, code: 'INTERNAL_ERROR', message: 'nope' },
          500,
        )
      },
    })

    await user.click(screen.getByRole('button', { name: 'Disconnect and delete' }))
    failDelete?.()

    expect(await screen.findByRole('alert')).toHaveTextContent(
      'We couldn’t finish disconnecting your account.',
    )
    expect(
      screen.getByRole('button', { name: 'Account menu: Camila' }),
    ).toBeVisible()
    expect(screen.getByTestId('location')).toHaveTextContent('/library')
  })
})

describe('Spotify Mode routing', () => {
  beforeEach(() => {
    setAuthState(testUser)
  })

  it('shows the full authenticated navigation', async () => {
    stubApi({})
    renderApp('/create/mix')
    await screen.findByRole('heading', { name: 'What goes into your mix?' })

    expect(linkLabels(mainNav())).toEqual(['Create', 'Library'])
    expect(
      linkLabels(screen.getByRole('navigation', { name: 'Create sections' })),
    ).toEqual(['Mix', 'Discover', 'Create with AI'])
    expect(mainNav().querySelector('[aria-current]')).toHaveTextContent('Create')
    expect(
      screen.getByRole('button', { name: 'Account menu: Camila' }),
    ).toBeVisible()
    expect(screen.queryByRole('button', { name: 'Connect Spotify' })).toBeNull()
  })

  it('keeps the Spotify Discover copy', async () => {
    stubApi({})
    renderApp('/create/discover')

    expect(
      await screen.findByRole('heading', { name: 'Your recipe' }),
    ).toBeVisible()
    expect(
      screen.getByRole('button', { name: 'Create Fuselist' }),
    ).toBeInTheDocument()
  })

  it.each([
    ['/library', 'Your Library'],
    ['/stats', 'Your stats'],
  ])('opens %s', async (route, heading) => {
    stubApi({})
    renderApp(route)

    expect(await screen.findByRole('heading', { name: heading })).toBeVisible()
    expect(screen.getByTestId('location')).toHaveTextContent(route)
  })

  it.each([
    '/create',
    '/library',
    '/stats',
    '/create/mix',
    '/create/discover',
    '/create/ai',
  ])('logs out from %s into the Guest app home', async (route) => {
    const user = userEvent.setup()
    const { calls } = stubApi({
      'GET /api/auth/me': () =>
        jsonResponse({ user: null, spotifyAccess: true, terms: ACCEPTED_TERMS }),
      'POST /api/auth/logout': () => jsonResponse({ ok: true }),
    })
    renderApp(route)

    await user.click(
      await screen.findByRole('button', { name: 'Account menu: Camila' }),
    )
    await user.click(screen.getByRole('menuitem', { name: 'Log out' }))

    expect(
      await screen.findByRole('heading', {
        name: 'What are we fusing today?',
      }),
    ).toBeVisible()
    expect(screen.getByTestId('location')).toHaveTextContent(/^\/create$/)
    expect(
      screen.queryByRole('button', { name: 'Account menu: Camila' }),
    ).toBeNull()
    expect(screen.queryByRole('link', { name: 'Library' })).toBeNull()
    expect(screen.queryByRole('link', { name: 'Stats' })).toBeNull()
    expect(
      screen.queryByText('Connect Spotify to use your Library.'),
    ).toBeNull()
    expect(
      screen.getAllByRole('button', { name: 'Connect Spotify' }).length,
    ).toBeGreaterThan(0)
    await waitFor(() =>
      expect(
        calls.filter((call) => call.url === '/api/auth/logout'),
      ).toHaveLength(1),
    )
  })

  it('forgets the Create with AI session on logout', async () => {
    const user = userEvent.setup()
    sessionStorage.setItem(
      'melofuse.aiSession',
      JSON.stringify({
        sessionId: 'session-id',
        accessKey: 'access-key',
        prompt: 'Music like Björk',
        playlistTitle: 'My run',
        removedPositions: [],
        curatedResult: null,
      }),
    )
    stubApi({
      'GET /api/ai/sessions/session-id': () =>
        jsonResponse({ statusCode: 500, code: 'INTERNAL_ERROR', message: 'Error' }, 500),
      'GET /api/auth/me': () =>
        jsonResponse({ user: null, spotifyAccess: true, terms: ACCEPTED_TERMS }),
      'POST /api/auth/logout': () => jsonResponse({ ok: true }),
    })
    renderApp('/create/ai')

    await user.click(
      await screen.findByRole('button', { name: 'Account menu: Camila' }),
    )
    await user.click(screen.getByRole('menuitem', { name: 'Log out' }))

    await screen.findByRole('heading', { name: 'What are we fusing today?' })
    expect(sessionStorage.getItem('melofuse.aiSession')).toBeNull()
  })

  it('aborts an in-flight generation on logout and ignores its late result', async () => {
    const user = userEvent.setup()
    const pending = pendingNdjsonResponse()
    stubApi({
      'GET /api/genres': () =>
        jsonResponse({ genres: [{ id: 'jazz', name: 'Jazz' }] }),
      'POST /api/previews/mix': () => pending.response,
      'GET /api/auth/me': () =>
        jsonResponse({ user: null, spotifyAccess: true, terms: ACCEPTED_TERMS }),
      'POST /api/auth/logout': () => jsonResponse({ ok: true }),
    })
    const { queryClient } = renderApp('/create/mix')
    const invalidateSpy = vi.spyOn(queryClient, 'invalidateQueries')

    await user.click(screen.getByRole('radio', { name: 'Genres' }))
    await user.click(await screen.findByRole('button', { name: /Jazz/ }))
    await user.click(screen.getByRole('button', { name: 'Create Fuselist' }))
    await screen.findByText('Melofusing your songs')

    await user.click(
      screen.getByRole('button', { name: 'Account menu: Camila' }),
    )
    await user.click(screen.getByRole('menuitem', { name: 'Log out' }))

    expect(screen.getByTestId('location')).toHaveTextContent(/^\/create$/)
    await screen.findByRole('heading', { name: 'What are we fusing today?' })

    // The generation resolves after logout already completed; its result
    // must not resurrect the authenticated UI or update stale caches.
    pending.push({ type: 'result', playlist: jazzPreview() })
    pending.close()
    await Promise.resolve()

    expect(screen.getByTestId('location')).toHaveTextContent(/^\/create$/)
    expect(
      screen.queryByRole('button', { name: 'Account menu: Camila' }),
    ).toBeNull()
    expect(invalidateSpy).not.toHaveBeenCalled()
  })
})
