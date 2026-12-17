import { screen, waitFor, within } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { useLocation } from 'react-router-dom'
import App from '@/App'
import { useLocaleStore } from '@/i18n/use-locale'
import type { Locale } from '@/i18n/messages'
import { api } from '@/lib/api'
import {
  generatedAiSessionState,
  storeAiSession,
  AI_SESSION_ID,
} from '@/test/ai-session-fixtures'
import {
  jsonResponse,
  renderWithProviders,
  setAuthState,
  stubApi,
  testUser, ACCEPTED_TERMS } from '@/test/app-harness'

const RETURN_TARGET_KEY = 'melofuse.appReturnTo'
const AI_SESSION_ROUTE = `GET /api/ai/sessions/${AI_SESSION_ID}`

function LocationProbe() {
  const location = useLocation()
  return (
    <p data-testid="location">{`${location.pathname}${location.search}`}</p>
  )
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

function location() {
  return screen.getByTestId('location')
}

function storeReturnTarget(target: string, markedAt = Date.now()) {
  sessionStorage.setItem(RETURN_TARGET_KEY, JSON.stringify({ target, markedAt }))
}

async function appHome() {
  return screen.findByRole('heading', { name: 'What are we fusing today?' })
}

function stubBrowserLocation(href: string) {
  const current = { href }
  vi.spyOn(window, 'location', 'get').mockReturnValue(
    current as unknown as Location,
  )
  return current
}

afterEach(() => {
  useLocaleStore.getState().setLocale('en')
  sessionStorage.clear()
  vi.unstubAllGlobals()
  vi.restoreAllMocks()
})

describe('Landing entry', () => {
  it('sends a Spotify session straight to the app home', async () => {
    setAuthState(testUser)
    stubApi({})
    renderApp('/')

    expect(await appHome()).toBeVisible()
    await waitFor(() => expect(location()).toHaveTextContent(/^\/create$/))
  })

  it('walks a Guest to the app home from the entry call to action', async () => {
    const user = userEvent.setup()
    setAuthState(null)
    stubApi({})
    renderApp('/')

    await user.click(
      await screen.findByRole('link', { name: 'Continue without Spotify' }),
    )

    expect(await appHome()).toBeVisible()
    expect(location()).toHaveTextContent(/^\/create$/)
  })

  it('explains how to start and links the access limit without starting login', async () => {
    const user = userEvent.setup()
    const loginUrl = vi.spyOn(api, 'loginUrl')
    setAuthState(null)
    stubApi({})
    renderApp('/')

    expect(
      await screen.findByText(
        'Mix artists or genres, follow a song somewhere new, or just tell us what you want to hear.',
      ),
    ).toBeVisible()
    expect(
      screen.getByText('Only enabled Spotify accounts can connect to Melofuse.'),
    ).toBeVisible()
    expect(screen.queryByText(/Connecting Spotify is optional/i)).toBeNull()
    expect(screen.queryByText(/created as private/i)).toBeNull()

    const details = screen.getByRole('link', { name: 'Learn more' })
    expect(details).toHaveAttribute('href', '/spotify-access')
    screen.getByRole('link', { name: 'Continue without Spotify' }).focus()
    await user.tab()
    await user.tab()
    expect(details).toHaveFocus()

    await user.click(details)

    expect(
      await screen.findByRole('heading', { level: 1, name: 'Spotify access' }),
    ).toBeVisible()
    expect(location()).toHaveTextContent(/^\/spotify-access$/)
    expect(loginUrl).not.toHaveBeenCalled()
  })

  it.each([
    [
      'es',
      'Mezcla artistas o géneros, sigue una canción hacia algo nuevo o cuéntanos qué quieres escuchar.',
      'La conexión con Spotify está limitada a cuentas habilitadas.',
      'Más información',
    ],
    [
      'pt',
      'Misture artistas ou gêneros, siga uma música até algo novo ou conte o que você quer ouvir.',
      'A conexão com o Spotify está limitada a contas habilitadas.',
      'Saiba mais',
    ],
  ] as const)(
    'shows the short landing copy in %s',
    async (locale: Locale, description, note, more) => {
      setAuthState(null)
      stubApi({})
      renderApp('/')
      useLocaleStore.getState().setLocale(locale)

      expect(await screen.findByText(description)).toBeVisible()
      expect(screen.getByRole('link', { name: more })).toHaveAttribute(
        'href',
        '/spotify-access',
      )
      expect(
        screen.getByRole('link', { name: more }).closest('p'),
      ).toHaveTextContent(note)
    },
  )

  it('never offers the Guest entry while the session is still unknown', async () => {
    setAuthState(null, false)
    let resolveSession: (() => void) | undefined
    const pending = new Promise<void>((resolve) => {
      resolveSession = resolve
    })
    stubApi({
      'GET /api/auth/me': async () => {
        await pending
        return jsonResponse({ terms: ACCEPTED_TERMS, user: testUser })
      },
    })
    renderApp('/')

    await screen.findByRole('heading', { level: 1, name: 'Fuse the music you love into new playlists.' })
    expect(
      screen.queryByRole('link', { name: 'Continue without Spotify' }),
    ).toBeNull()
    expect(screen.queryByRole('link', { name: 'Learn more' })).toBeNull()
    expect(location()).toHaveTextContent(/^\/$/)

    resolveSession?.()

    expect(await appHome()).toBeVisible()
  })
})

describe('OAuth feedback on the landing page', () => {
  it('keeps a failure visible even when a Melofuse session is still valid', async () => {
    const user = userEvent.setup()
    setAuthState(testUser)
    stubApi({})
    renderApp('/?auth_error=access_restricted')

    const notice = await screen.findByRole('status')
    expect(notice).toHaveTextContent(/isn’t enabled to connect with Melofuse/i)
    expect(
      within(notice).queryByRole('button', { name: 'Connect Spotify' }),
    ).toBeNull()
    expect(
      within(notice).getByRole('link', { name: 'More information' }),
    ).toHaveAttribute('href', '/spotify-access')
    await waitFor(() => expect(location()).toHaveTextContent(/^\/$/))
    expect(
      screen.getByRole('link', { name: 'Go to Melofuse' }),
    ).toHaveAttribute('href', '/create')
    expect(screen.queryByRole('link', { name: 'Learn more' })).toBeNull()

    await user.click(screen.getByRole('button', { name: 'Dismiss' }))

    expect(screen.queryByRole('status')).toBeNull()
    expect(location()).toHaveTextContent(/^\/$/)
  })

  it('drops a pending return target after a failed attempt', async () => {
    setAuthState(null)
    stubApi({})
    storeReturnTarget('/create/mix')
    renderApp('/?auth_error=access_denied')

    await screen.findByRole('status')
    await waitFor(() =>
      expect(sessionStorage.getItem(RETURN_TARGET_KEY)).toBeNull(),
    )
  })

  it('does not inherit a pending target into a login started from the landing page', async () => {
    const user = userEvent.setup()
    setAuthState(null)
    stubApi({})
    storeReturnTarget('/create/discover')
    const browser = stubBrowserLocation('http://localhost/')
    renderApp('/')

    await user.click(
      (await screen.findAllByRole('button', { name: 'Connect Spotify' }))[0],
    )

    expect(browser.href).toBe(api.loginUrl())
    expect(sessionStorage.getItem(RETURN_TARGET_KEY)).toBeNull()
  })
})

describe('Contextual Spotify connection', () => {
  it.each(['/create/mix', '/create/discover', '/create/ai'])(
    'remembers %s when the connection starts there',
    async (route) => {
      const user = userEvent.setup()
      setAuthState(null)
      stubApi({})
      const browser = stubBrowserLocation(`http://localhost${route}`)
      renderApp(route)

      await user.click(
        (await screen.findAllByRole('button', { name: 'Connect Spotify' }))[0],
      )

      expect(browser.href).toBe(api.loginUrl())
      expect(sessionStorage.getItem(RETURN_TARGET_KEY)).toContain(route)
    },
  )

  it.each(['/create/mix', '/create/discover'])(
    'returns to %s once the callback lands on the app home',
    async (route) => {
      setAuthState(testUser)
      stubApi({})
      storeReturnTarget(route)
      renderApp('/create')

      await waitFor(() => expect(location()).toHaveTextContent(route))
      expect(sessionStorage.getItem(RETURN_TARGET_KEY)).toBeNull()
    },
  )

  it('consumes the target only once', async () => {
    setAuthState(testUser)
    stubApi({})
    storeReturnTarget('/create/discover')

    const first = renderApp('/create')
    await waitFor(() => expect(location()).toHaveTextContent('/create/discover'))
    first.unmount()

    renderApp('/create')

    expect(await appHome()).toBeVisible()
    expect(location()).toHaveTextContent(/^\/create$/)
  })

  it('ignores a target that is no longer fresh', async () => {
    setAuthState(testUser)
    stubApi({})
    storeReturnTarget('/create/mix', Date.now() - 16 * 60_000)
    renderApp('/create')

    expect(await appHome()).toBeVisible()
    expect(location()).toHaveTextContent(/^\/create$/)
  })

  it.each([
    'https://evil.example/create/mix',
    '//evil.example/create/mix',
    '/create/mix?next=/stats',
    '/library',
    '/stats',
  ])('refuses %s as a return target', async (target) => {
    setAuthState(testUser)
    stubApi({})
    storeReturnTarget(target)
    renderApp('/create')

    expect(await appHome()).toBeVisible()
    expect(location()).toHaveTextContent(/^\/create$/)
  })

  it('returns to Create with AI with its session intact and nothing published', async () => {
    setAuthState(testUser)
    storeAiSession()
    storeReturnTarget('/create/ai')
    const { calls } = stubApi({
      [AI_SESSION_ROUTE]: () => jsonResponse(generatedAiSessionState()),
    })
    renderApp('/create')

    await waitFor(() => expect(location()).toHaveTextContent('/create/ai'))
    expect(
      await screen.findByRole('button', { name: 'Save to Spotify' }),
    ).toBeVisible()
    expect(sessionStorage.getItem('melofuse.aiSession')).not.toBeNull()
    expect(sessionStorage.getItem(RETURN_TARGET_KEY)).toBeNull()
    expect(calls.filter((call) => call.method === 'POST')).toEqual([])
  })
})

describe('App shell logo', () => {
  it.each([
    '/create',
    '/create/mix',
    '/create/discover',
    '/create/ai',
    '/library',
    '/stats',
  ])('points at the app home from %s', async (route) => {
    setAuthState(testUser)
    stubApi({})
    renderApp(route)

    const logo = await screen.findByRole('link', { name: 'Melofuse home' })
    expect(logo).toHaveAttribute('href', '/create')
  })
})
