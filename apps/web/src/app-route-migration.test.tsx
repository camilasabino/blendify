import { act, screen, waitFor } from '@testing-library/react'
import { useLocation } from 'react-router-dom'
import App from '@/App'
import {
  AI_PATH,
  APP_HOME_PATH,
  DISCOVER_PATH,
  LIBRARY_PATH,
  MIX_PATH,
  STATS_PATH,
} from '@/lib/app-routes'
import { markAppReturnTarget } from '@/lib/app-return-target'
import { LEGACY_APP_ROUTES } from '@/lib/legacy-app-routes'
import {
  ACCEPTED_TERMS,
  jsonResponse,
  renderWithProviders,
  setAuthState,
  stubApi,
  testUser,
} from '@/test/app-harness'

function LocationProbe() {
  const { pathname, search, hash } = useLocation()
  return <p data-testid="location">{pathname + search + hash}</p>
}

function renderApp(route: string) {
  return renderWithProviders(
    <>
      <App />
      <LocationProbe />
    </>,
    { route },
  )
}

function expectLocation(href: string) {
  return waitFor(() =>
    expect(screen.getByTestId('location').textContent).toBe(href),
  )
}

const APP_ROUTES = [
  APP_HOME_PATH,
  MIX_PATH,
  DISCOVER_PATH,
  AI_PATH,
  LIBRARY_PATH,
  STATS_PATH,
]

afterEach(() => {
  vi.unstubAllGlobals()
  vi.restoreAllMocks()
  sessionStorage.clear()
})

describe('former /app URLs', () => {
  beforeEach(() => {
    setAuthState(testUser)
    stubApi({})
  })

  it('cover the six routes and nothing else', () => {
    expect(LEGACY_APP_ROUTES).toEqual({
      '/app': '/create',
      '/app/mix': '/create/mix',
      '/app/discover': '/create/discover',
      '/app/ai': '/create/ai',
      '/app/library': '/library',
      '/app/stats': '/stats',
    })
  })

  it.each(Object.entries(LEGACY_APP_ROUTES))('sends %s to %s', async (from, to) => {
    renderApp(from)

    await expectLocation(to)
  })

  it.each(Object.entries(LEGACY_APP_ROUTES))(
    'keeps the query string and fragment from %s',
    async (from, to) => {
      renderApp(`${from}?lang=es&utm_source=bookmark#details`)

      await expectLocation(`${to}?lang=es&utm_source=bookmark#details`)
    },
  )

  it.each(Object.entries(LEGACY_APP_ROUTES))(
    'accepts %s with a trailing slash',
    async (from, to) => {
      renderApp(`${from}/`)

      await expectLocation(to)
    },
  )

  it('replaces the history entry, so Back does not bounce', async () => {
    const { router } = renderApp('/privacy')
    await screen.findByRole('heading', { level: 1, name: 'Privacy Policy' })

    await act(() => router.navigate('/app/mix'))
    await expectLocation(MIX_PATH)

    await act(() => router.navigate(-1))
    await expectLocation('/privacy')
  })

  it.each(['/app/unknown', '/app/mix/extra', '/app/create', '/app/terms'])(
    'does not translate the unknown path %s into an app route',
    async (path) => {
      setAuthState(null)
      const { router } = renderApp(path)

      await expectLocation('/')
      expect(router.state.location.pathname).toBe('/')
    },
  )
})

describe('OAuth callback from an API that still sends /app', () => {
  beforeEach(() => {
    setAuthState(testUser)
    stubApi({})
  })

  it('lands on the app home when no return target is pending', async () => {
    renderApp('/app')

    expect(
      await screen.findByRole('heading', {
        level: 1,
        name: 'What do you want to create?',
      }),
    ).toBeVisible()
    await expectLocation(APP_HOME_PATH)
  })

  it.each([MIX_PATH, DISCOVER_PATH, AI_PATH])(
    'returns to %s when the login started there',
    async (target) => {
      markAppReturnTarget(target)

      renderApp('/app')

      await expectLocation(target)
    },
  )

  it('falls back to the app home for a target stored by the previous web', async () => {
    sessionStorage.setItem(
      'melofuse.appReturnTo',
      JSON.stringify({ target: '/app/mix', markedAt: Date.now() }),
    )

    renderApp('/app')

    expect(
      await screen.findByRole('heading', {
        level: 1,
        name: 'What do you want to create?',
      }),
    ).toBeVisible()
    await expectLocation(APP_HOME_PATH)
    expect(sessionStorage.getItem('melofuse.appReturnTo')).toBeNull()
  })
})

describe('Guest Mode through a former URL', () => {
  beforeEach(() => {
    setAuthState(null)
    stubApi({})
  })

  it.each([
    ['/app/library', 'Connect Spotify to use your Library.'],
    ['/app/stats', 'Connect Spotify to see your stats.'],
  ])('sends %s to the app home with the Spotify notice', async (from, notice) => {
    renderApp(from)

    expect(await screen.findByText(notice)).toBeVisible()
    await expectLocation(APP_HOME_PATH)
  })
})

describe('guards without a shared path prefix', () => {
  it.each(APP_ROUTES)('%s waits behind the Terms gate', async (route) => {
    const terms = { ...ACCEPTED_TERMS, accepted: false }
    setAuthState(testUser, true, true, false, terms)
    stubApi({
      'GET /api/auth/me': () =>
        jsonResponse({ user: testUser, spotifyAccess: true, terms }),
    })

    renderApp(route)

    expect(
      await screen.findByRole('heading', {
        name: 'Accept the Terms of Use to continue',
      }),
    ).toBeVisible()
    await expectLocation(route)
  })

  it.each(APP_ROUTES.filter((route) => route !== APP_HOME_PATH))(
    '%s shows the access notice without Spotify access',
    async (route) => {
      setAuthState(null, true, false)
      stubApi({
        'GET /api/auth/me': () =>
          jsonResponse({ user: null, spotifyAccess: false, terms: ACCEPTED_TERMS }),
      })

      renderApp(route)

      expect(
        await screen.findByRole('heading', {
          name: 'Creating playlists requires authorized Spotify access',
        }),
      ).toBeVisible()
      await expectLocation(route)
    },
  )
})
