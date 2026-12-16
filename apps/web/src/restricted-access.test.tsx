import { act, screen, waitFor, within } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import App from '@/App'
import type { Locale } from '@/i18n/messages'
import { useLocaleStore } from '@/i18n/use-locale'
import { api, type User } from '@/lib/api'
import {
  jsonResponse,
  renderWithProviders,
  setAuthState,
  stubApi,
  testUser, ACCEPTED_TERMS } from '@/test/app-harness'

const RESTRICTED_TITLE = 'Creating playlists requires authorized Spotify access'

function restrictedResponse(status = 401) {
  return jsonResponse(
    {
      statusCode: status,
      code: 'SPOTIFY_ACCESS_RESTRICTED',
      message: 'This feature requires a Spotify account authorized for Melofuse.',
    },
    status,
  )
}

function renderApp(
  route: string,
  { user = null, access = false }: { user?: User | null; access?: boolean } = {},
) {
  setAuthState(user, true, access)
  return renderWithProviders(<App />, { route })
}

function restrictedHeading() {
  return screen.findByRole('heading', { level: 1, name: RESTRICTED_TITLE })
}

beforeEach(() => {
  stubApi({})
})

afterEach(() => {
  vi.unstubAllGlobals()
  vi.restoreAllMocks()
})

describe('restricted Spotify access', () => {
  it.each(['/create/mix', '/create/discover', '/create/ai'])(
    'explains the restriction at %s instead of offering a form',
    async (route) => {
      renderApp(route)

      expect(await restrictedHeading()).toBeVisible()
      expect(document.querySelector('form')).toBeNull()
      expect(screen.queryByRole('textbox')).toBeNull()
      expect(screen.queryByRole('combobox')).toBeNull()
      expect(
        screen.getAllByRole('button', { name: 'Connect Spotify' }).length,
      ).toBeGreaterThan(0)
      expect(screen.getByRole('link', { name: 'Learn more' })).toHaveAttribute(
        'href',
        '/spotify-access',
      )
    },
  )

  it.each(['/library', '/stats'])(
    'explains the restriction to a Guest deep link at %s',
    async (route) => {
      renderApp(route)

      expect(await restrictedHeading()).toBeVisible()
    },
  )

  it('keeps the creation options on the home page and explains access', async () => {
    renderApp('/create')

    expect(
      await screen.findByRole('heading', { name: 'What do you want to create?' }),
    ).toBeVisible()
    const options = screen.getByRole('list', { name: 'Ways to create' })
    expect(within(options).getAllByRole('listitem').length).toBeGreaterThanOrEqual(2)
    expect(within(options).queryByRole('link')).toBeNull()
    expect(screen.getByText(/authorized for this integration/)).toBeVisible()
    expect(screen.queryByText(/options above work without/)).toBeNull()
  })

  it('tells a signed-in unauthorized account how to leave', async () => {
    renderApp('/create/mix', { user: testUser })

    expect(await restrictedHeading()).toBeVisible()
    expect(screen.getByText(/disconnect Spotify from the account menu/)).toBeVisible()
    expect(screen.queryByRole('button', { name: 'Connect Spotify' })).toBeNull()
    expect(screen.queryByRole('link', { name: 'Library' })).toBeNull()
    expect(screen.queryByRole('link', { name: 'Create' })).toBeNull()
    expect(screen.queryByRole('button', { name: 'Save to Library' })).toBeNull()
  })

  it('keeps the landing entry and drops the claim that no account is needed', async () => {
    renderApp('/')

    expect(
      await screen.findByText(
        'Creating playlists currently requires a Spotify account authorized for Melofuse.',
        { exact: false },
      ),
    ).toBeVisible()
    expect(
      screen.getByRole('heading', { level: 1, name: 'Fuse the music you love into new playlists.' }),
    ).toBeVisible()
    expect(
      screen.queryByRole('link', { name: 'Continue without Spotify' }),
    ).toBeNull()
    expect(screen.queryByRole('link', { name: 'Go to Melofuse' })).toBeNull()
    expect(
      screen.getAllByRole('button', { name: 'Connect Spotify' }),
    ).toHaveLength(1)
  })

  it('describes the restriction on the access page', async () => {
    renderApp('/spotify-access')

    expect(
      await screen.findByText(/you can’t create playlists without/),
    ).toBeVisible()
    expect(document.body).not.toHaveTextContent(/Soundiiz/)
    expect(
      screen.getByRole('link', { name: 'Continue in Melofuse' }),
    ).toHaveAttribute('href', '/create')
  })

  it.each<[Locale, string]>([
    ['es', 'Crear playlists requiere acceso autorizado a Spotify'],
    ['pt', 'Criar playlists exige acesso autorizado ao Spotify'],
  ])('is localized in %s', async (locale, title) => {
    renderApp('/create/mix')
    act(() => useLocaleStore.getState().setLocale(locale))

    expect(
      await screen.findByRole('heading', { level: 1, name: title }),
    ).toBeVisible()
  })

  it('leaves the authorized experience in place', async () => {
    renderApp('/create', { user: testUser, access: true })

    expect(
      await screen.findByRole('heading', { name: 'What do you want to create?' }),
    ).toBeVisible()
    expect(screen.queryByText(RESTRICTED_TITLE)).toBeNull()
  })

  it('replaces a stale form once the API reports the restriction', async () => {
    stubApi({
      'GET /api/artists/search': () => restrictedResponse(),
      'GET /api/auth/me': () =>
        jsonResponse({ terms: ACCEPTED_TERMS, user: null, spotifyAccess: false }),
    })
    renderApp('/create/mix', { access: true })
    await screen.findByRole('combobox')

    await act(async () => {
      await api.searchArtists('synthetic').catch(() => undefined)
    })

    expect(await restrictedHeading()).toBeVisible()
    expect(screen.queryByRole('combobox')).toBeNull()
  })

  it('drops a Guest result and AI session kept by the tab', async () => {
    sessionStorage.setItem('melofuse.guestResult', '{"stale":true}')
    sessionStorage.setItem('melofuse.aiSession', '{"stale":true}')

    renderApp('/create/mix')

    await restrictedHeading()
    await waitFor(() => {
      expect(sessionStorage.getItem('melofuse.guestResult')).toBeNull()
      expect(sessionStorage.getItem('melofuse.aiSession')).toBeNull()
    })
  })

  it('shows the restricted experience after an authorized account logs out', async () => {
    const user = userEvent.setup()
    stubApi({
      'POST /api/auth/logout': () => jsonResponse({ ok: true }),
      'GET /api/auth/me': () =>
        jsonResponse({ terms: ACCEPTED_TERMS, user: null, spotifyAccess: false }),
    })
    renderApp('/create', { user: testUser, access: true })

    await user.click(await screen.findByRole('button', { name: /Camila/ }))
    await user.click(await screen.findByRole('menuitem', { name: 'Log out' }))

    expect(
      await screen.findByText(/only creates playlists for Spotify accounts/),
    ).toBeVisible()
  })
})
