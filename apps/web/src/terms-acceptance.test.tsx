import { screen, waitFor, within } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { TERMS_VERSION } from '@melofuse/contracts'
import App from '@/App'
import { useLocaleStore } from '@/i18n/use-locale'
import { api } from '@/lib/api'
import { useAuthStore } from '@/stores/auth-store'
import { useTermsPromptStore } from '@/stores/terms-prompt-store'
import {
  jsonResponse,
  renderWithProviders,
  setAuthState,
  stubApi,
  testUser,
} from '@/test/app-harness'

const PENDING = { version: TERMS_VERSION, accepted: false }

function renderApp(route: string) {
  return renderWithProviders(<App />, { route })
}

function stubBrowserLocation(href: string) {
  const current = { href }
  vi.spyOn(window, 'location', 'get').mockReturnValue(
    current as unknown as Location,
  )
  return current
}

function acceptRoute() {
  return {
    'POST /api/terms/accept': () =>
      jsonResponse({ version: TERMS_VERSION, accepted: true }, 201),
  }
}

afterEach(() => {
  useTermsPromptStore.setState({ open: false })
  useLocaleStore.getState().setLocale('en')
  sessionStorage.clear()
  vi.unstubAllGlobals()
  vi.restoreAllMocks()
})

describe('legal pages before authentication', () => {
  it('serves the Terms of Use without a session or any API call', async () => {
    setAuthState(null, true, true, false, PENDING)
    const { calls } = stubApi({})

    renderApp('/terms')

    expect(
      await screen.findByRole('heading', { level: 1, name: 'Terms of Use' }),
    ).toBeVisible()
    expect(screen.getByText(/Version 2026-12-14/)).toBeVisible()
    expect(
      calls.filter((call) => call.url.startsWith('/api/terms')),
    ).toHaveLength(0)
  })

  it.each([
    ['en', 'Terms of Use'],
    ['es', 'Términos de uso'],
    ['pt', 'Termos de Uso'],
  ] as const)('renders the Terms of Use in %s', async (locale, title) => {
    useLocaleStore.getState().setLocale(locale)
    setAuthState(null, true, true, false, PENDING)
    stubApi({})

    renderApp('/terms')
    useLocaleStore.getState().setLocale(locale)

    expect(
      await screen.findByRole('heading', { level: 1, name: title }),
    ).toBeVisible()
  })

  it('links the legal pages and states the non-affiliation from the landing page', async () => {
    setAuthState(null, true, true, false, PENDING)
    stubApi({})

    renderApp('/')

    expect(await screen.findByRole('link', { name: 'Terms' })).toHaveAttribute(
      'href',
      '/terms',
    )
    expect(screen.getByRole('link', { name: 'Privacy' })).toHaveAttribute(
      'href',
      '/privacy',
    )
    expect(
      screen.getByText(/not affiliated with, sponsored by or endorsed by Spotify/),
    ).toBeVisible()
  })

  it('links the Privacy Policy back to the Terms of Use', async () => {
    setAuthState(null, true, true, false, PENDING)
    stubApi({})

    renderApp('/privacy')

    const nav = await screen.findByRole('navigation', { name: 'Privacy Policy' })
    expect(within(nav).getByRole('link', { name: 'Terms of Use' })).toHaveAttribute(
      'href',
      '/terms',
    )
  })
})

describe('accepting before connecting Spotify', () => {
  it('asks first, with nothing preselected, and sends nothing when declined', async () => {
    const user = userEvent.setup()
    setAuthState(null, true, true, false, PENDING)
    const { calls } = stubApi({})
    const browser = stubBrowserLocation('http://localhost/')
    renderApp('/')

    await user.click(
      (await screen.findAllByRole('button', { name: 'Connect Spotify' }))[0],
    )

    const dialog = await screen.findByRole('dialog', {
      name: 'Before you connect Spotify',
    })
    expect(within(dialog).getByRole('checkbox')).not.toBeChecked()
    expect(
      within(dialog).getByRole('button', { name: 'Accept and connect Spotify' }),
    ).toBeDisabled()
    expect(
      within(dialog).getByRole('link', { name: /Read the Terms of Use/ }),
    ).toHaveAttribute('href', '/terms')
    expect(
      within(dialog).getByRole('link', { name: /Read the Privacy Policy/ }),
    ).toHaveAttribute('href', '/privacy')

    await user.click(within(dialog).getByRole('button', { name: 'Not now' }))

    await waitFor(() => expect(screen.queryByRole('dialog')).toBeNull())
    expect(browser.href).toBe('http://localhost/')
    expect(calls.filter((call) => call.method === 'POST')).toHaveLength(0)
  })

  it('records the acceptance, then starts the Spotify sign-in', async () => {
    const user = userEvent.setup()
    setAuthState(null, true, true, false, PENDING)
    const { calls } = stubApi(acceptRoute())
    const browser = stubBrowserLocation('http://localhost/')
    renderApp('/')

    await user.click(
      (await screen.findAllByRole('button', { name: 'Connect Spotify' }))[0],
    )
    const dialog = await screen.findByRole('dialog')
    await user.click(within(dialog).getByRole('checkbox'))
    await user.click(
      within(dialog).getByRole('button', { name: 'Accept and connect Spotify' }),
    )

    await waitFor(() => expect(browser.href).toBe(api.loginUrl()))
    expect(calls.find((call) => call.url === '/api/terms/accept')).toMatchObject({
      method: 'POST',
      body: { version: TERMS_VERSION },
    })
    expect(useAuthStore.getState().terms?.accepted).toBe(true)
  })

  it('does not start the sign-in when the acceptance cannot be saved', async () => {
    const user = userEvent.setup()
    setAuthState(null, true, true, false, PENDING)
    stubApi({
      'POST /api/terms/accept': () =>
        jsonResponse({ statusCode: 500, code: 'INTERNAL_ERROR', message: 'x' }, 500),
    })
    const browser = stubBrowserLocation('http://localhost/')
    renderApp('/')

    await user.click(
      (await screen.findAllByRole('button', { name: 'Connect Spotify' }))[0],
    )
    const dialog = await screen.findByRole('dialog')
    await user.click(within(dialog).getByRole('checkbox'))
    await user.click(
      within(dialog).getByRole('button', { name: 'Accept and connect Spotify' }),
    )

    expect(await within(dialog).findByRole('alert')).toHaveTextContent(
      'We couldn’t save your acceptance',
    )
    expect(browser.href).toBe('http://localhost/')
  })

  it('lets an existing account sign in without accepting, to manage or delete it', async () => {
    const user = userEvent.setup()
    setAuthState(null, true, true, false, PENDING)
    const { calls } = stubApi({})
    const browser = stubBrowserLocation('http://localhost/')
    renderApp('/')

    await user.click(
      (await screen.findAllByRole('button', { name: 'Connect Spotify' }))[0],
    )
    await user.click(
      await screen.findByRole('button', {
        name: /Already have an account and only want to manage or delete it/,
      }),
    )

    expect(browser.href).toBe(api.loginUrl())
    expect(calls.filter((call) => call.method === 'POST')).toHaveLength(0)
  })

  it('goes straight to Spotify once the agreement is already accepted', async () => {
    const user = userEvent.setup()
    setAuthState(null)
    stubApi({})
    const browser = stubBrowserLocation('http://localhost/')
    renderApp('/')

    await user.click(
      (await screen.findAllByRole('button', { name: 'Connect Spotify' }))[0],
    )

    expect(browser.href).toBe(api.loginUrl())
    expect(screen.queryByRole('dialog')).toBeNull()
  })

  it.each([
    ['es', 'Antes de conectar Spotify'],
    ['pt', 'Antes de conectar o Spotify'],
  ] as const)('asks in %s', async (locale, title) => {
    const user = userEvent.setup()
    setAuthState(null, true, true, false, PENDING)
    stubApi({})
    renderApp('/')
    useLocaleStore.getState().setLocale(locale)

    await user.click(
      (await screen.findAllByRole('button', { name: /Spotify/ }))[0],
    )

    expect(await screen.findByRole('dialog', { name: title })).toBeVisible()
  })
})

describe('accepting the current version while signed in', () => {
  it('holds back the app until a new account accepts, leaving the account menu in reach', async () => {
    const user = userEvent.setup()
    setAuthState(testUser, true, true, false, PENDING)
    const { calls } = stubApi(acceptRoute())
    renderApp('/create/mix')

    expect(
      await screen.findByRole('heading', {
        level: 1,
        name: 'Accept the Terms of Use to continue',
      }),
    ).toBeVisible()
    expect(screen.queryByRole('combobox')).toBeNull()
    expect(screen.getByRole('button', { name: /Camila/ })).toBeVisible()
    expect(calls.filter((call) => call.url.startsWith('/api/artists'))).toHaveLength(0)

    const accept = screen.getByRole('button', { name: 'Accept and continue' })
    expect(accept).toBeDisabled()
    await user.click(screen.getByRole('checkbox'))
    await user.click(accept)

    expect(await screen.findByRole('combobox')).toBeVisible()
    expect(
      calls.find((call) => call.url === '/api/terms/accept')?.body,
    ).toEqual({ version: TERMS_VERSION })
  })

  it('asks again when the agreement version changed', async () => {
    setAuthState(testUser, true, true, false, {
      version: TERMS_VERSION,
      accepted: false,
    })
    stubApi({})
    renderApp('/create')

    expect(
      await screen.findByText(/If they changed since you last accepted them/),
    ).toBeVisible()
  })

  it('keeps logout and account deletion reachable before accepting', async () => {
    const user = userEvent.setup()
    setAuthState(testUser, true, true, false, PENDING)
    stubApi({})
    renderApp('/create')

    await user.click(await screen.findByRole('button', { name: /Camila/ }))

    expect(await screen.findByRole('menuitem', { name: 'Log out' })).toBeVisible()
    expect(
      screen.getByRole('menuitem', {
        name: 'Disconnect Spotify and delete account…',
      }),
    ).toBeVisible()
  })

  it('does not ask an account outside the access tier to accept', async () => {
    setAuthState(testUser, true, false, false, PENDING)
    stubApi({})
    renderApp('/create/mix')

    expect(
      await screen.findByRole('heading', {
        level: 1,
        name: 'Creating playlists requires authorized Spotify access',
      }),
    ).toBeVisible()
    expect(screen.queryByRole('checkbox')).toBeNull()
  })

  it('re-reads the session when the API asks for acceptance mid-session', async () => {
    setAuthState(testUser, true, true, false, {
      version: TERMS_VERSION,
      accepted: true,
    })
    stubApi({
      'GET /api/artists/search': () =>
        jsonResponse(
          {
            statusCode: 403,
            code: 'TERMS_ACCEPTANCE_REQUIRED',
            message: 'accept',
            details: { version: TERMS_VERSION },
          },
          403,
        ),
      'GET /api/auth/me': () =>
        jsonResponse({
          user: testUser,
          spotifyAccess: true,
          terms: { version: '2027-01-01', accepted: false },
        }),
    })
    renderApp('/create/mix')
    await screen.findByRole('combobox')

    await api.searchArtists('synthetic').catch(() => undefined)

    expect(
      await screen.findByRole('heading', {
        level: 1,
        name: 'Accept the Terms of Use to continue',
      }),
    ).toBeVisible()
  })
})
