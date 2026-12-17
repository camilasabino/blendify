import { act, screen, waitFor } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import App from '@/App'
import { useLocaleStore } from '@/i18n/use-locale'
import { forgetVerifiedRoutes } from '@/lib/runtime-recovery/route-preflight'
import { reloadPage } from '@/lib/runtime-recovery/reload-page'
import { hasUnsavedWork } from '@/lib/runtime-recovery/unsaved-work'
import {
  jsonResponse,
  renderWithProviders,
  setAuthState,
  stubApi,
  testUser,
} from '@/test/app-harness'

const chunks = vi.hoisted(() => ({ libraryAvailable: false }))

vi.mock('@/lib/runtime-recovery/reload-page', () => ({ reloadPage: vi.fn() }))

vi.mock('@/pages/library-page', () => ({
  get LibraryPage() {
    if (!chunks.libraryAvailable) {
      throw new TypeError(
        'Failed to fetch dynamically imported module: https://melofuse.app/assets/library-page-Ab12Cd34.js',
      )
    }
    return () => <h1>Your Library</h1>
  },
}))

async function dirtyTheDiscoverForm(user: ReturnType<typeof userEvent.setup>) {
  await screen.findByRole('heading', { name: 'Your recipe' })
  await user.click(screen.getByRole('radio', { name: /Deep cuts/ }))
  await waitFor(() => expect(hasUnsavedWork()).toBe(true))
}

beforeEach(() => {
  sessionStorage.clear()
  setAuthState(testUser, true, true)
  forgetVerifiedRoutes()
  chunks.libraryAvailable = false
  vi.spyOn(console, 'error').mockImplementation(() => {})
})

afterEach(() => {
  vi.restoreAllMocks()
  vi.mocked(reloadPage).mockClear()
  useLocaleStore.getState().setLocale('en')
})

describe('leaving a form with unsaved changes after a deploy', () => {
  it('keeps the page and the changes when the next page no longer exists', async () => {
    const user = userEvent.setup()
    const { calls } = stubApi({ 'GET /api/genres': () => jsonResponse({ genres: [] }) })
    const { router } = renderWithProviders(<App />, { route: '/create/discover' })
    await dirtyTheDiscoverForm(user)

    await user.click(screen.getByRole('link', { name: 'Library' }))

    expect(
      await screen.findByRole('heading', { name: 'We couldn’t open that page' }),
    ).toBeVisible()
    expect(screen.getByText(/There’s a new version of Melofuse/)).toBeVisible()
    expect(router.state.location.pathname).toBe('/create/discover')
    expect(screen.getByRole('radio', { name: /Deep cuts/ })).toBeChecked()
    expect(reloadPage).not.toHaveBeenCalled()
    expect(calls.filter((call) => call.method !== 'GET')).toEqual([])
    expect(document.body.textContent).not.toMatch(/dynamically imported|assets\//)
  })

  it('protects the Mix form the same way', async () => {
    const user = userEvent.setup()
    stubApi({ 'GET /api/genres': () => jsonResponse({ genres: [] }) })
    const { router } = renderWithProviders(<App />, { route: '/create/mix' })
    await screen.findByRole('heading', { name: 'Your recipe' })
    await user.click(screen.getByRole('radio', { name: /Deep cuts/ }))
    await waitFor(() => expect(hasUnsavedWork()).toBe(true))

    await user.click(screen.getByRole('link', { name: 'Library' }))

    expect(
      await screen.findByRole('heading', { name: 'We couldn’t open that page' }),
    ).toBeVisible()
    expect(router.state.location.pathname).toBe('/create/mix')
  })

  it('stays on the page when asked to, and asks again on the next attempt', async () => {
    const user = userEvent.setup()
    stubApi({ 'GET /api/genres': () => jsonResponse({ genres: [] }) })
    const { router } = renderWithProviders(<App />, { route: '/create/discover' })
    await dirtyTheDiscoverForm(user)
    await user.click(screen.getByRole('link', { name: 'Library' }))
    await screen.findByRole('heading', { name: 'We couldn’t open that page' })

    await user.click(screen.getByRole('button', { name: 'Stay on this page' }))

    await waitFor(() =>
      expect(screen.queryByRole('heading', { name: 'We couldn’t open that page' })).toBeNull(),
    )
    expect(router.state.location.pathname).toBe('/create/discover')
    expect(screen.getByRole('radio', { name: /Deep cuts/ })).toBeChecked()

    await user.click(screen.getByRole('link', { name: 'Library' }))
    expect(
      await screen.findByRole('heading', { name: 'We couldn’t open that page' }),
    ).toBeVisible()
  })

  it('updates on its own once the user confirms leaving', async () => {
    const user = userEvent.setup()
    stubApi({ 'GET /api/genres': () => jsonResponse({ genres: [] }) })
    renderWithProviders(<App />, { route: '/create/discover' })
    await dirtyTheDiscoverForm(user)
    await user.click(screen.getByRole('link', { name: 'Library' }))
    await screen.findByRole('heading', { name: 'We couldn’t open that page' })

    await user.click(screen.getByRole('button', { name: 'Leave anyway' }))

    await waitFor(() => expect(reloadPage).toHaveBeenCalledTimes(1))
  })

  it('never holds a log out, even with unsaved changes and a missing page', async () => {
    const user = userEvent.setup()
    stubApi({
      'GET /api/genres': () => jsonResponse({ genres: [] }),
      'POST /api/auth/logout': () => jsonResponse({ ok: true }),
    })
    const { router } = renderWithProviders(<App />, { route: '/create/discover' })
    await dirtyTheDiscoverForm(user)

    await user.click(screen.getByRole('button', { name: 'Account menu: Camila' }))
    await user.click(screen.getByRole('menuitem', { name: 'Log out' }))

    expect(router.state.location.pathname).toBe('/create')
    expect(screen.queryByRole('heading', { name: 'We couldn’t open that page' })).toBeNull()
  })

  it('does not guard a page without changes', async () => {
    const user = userEvent.setup()
    stubApi({ 'GET /api/genres': () => jsonResponse({ genres: [] }) })
    renderWithProviders(<App />, { route: '/create/discover' })
    await screen.findByRole('heading', { name: 'Your recipe' })
    expect(hasUnsavedWork()).toBe(false)

    await user.click(screen.getByRole('link', { name: 'Library' }))

    expect(await screen.findByText('Updating Melofuse…')).toBeVisible()
    expect(reloadPage).toHaveBeenCalledTimes(1)
    expect(screen.queryByRole('heading', { name: 'We couldn’t open that page' })).toBeNull()
  })

  it('blames the connection, not a new version, when offline', async () => {
    const user = userEvent.setup()
    stubApi({ 'GET /api/genres': () => jsonResponse({ genres: [] }) })
    renderWithProviders(<App />, { route: '/create/discover' })
    await dirtyTheDiscoverForm(user)
    vi.spyOn(navigator, 'onLine', 'get').mockReturnValue(false)

    await user.click(screen.getByRole('link', { name: 'Library' }))

    expect(await screen.findByText(/You seem to be offline/)).toBeVisible()
    expect(screen.queryByText(/There’s a new version of Melofuse/)).toBeNull()
  })

  it('speaks the selected language', async () => {
    const user = userEvent.setup()
    stubApi({ 'GET /api/genres': () => jsonResponse({ genres: [] }) })
    renderWithProviders(<App />, { route: '/create/discover' })
    await screen.findByRole('heading', { name: 'Your recipe' })
    act(() => useLocaleStore.getState().setLocale('es'))
    await user.click(screen.getByRole('radio', { name: /Menos obvias/ }))
    await waitFor(() => expect(hasUnsavedWork()).toBe(true))

    await user.click(screen.getByRole('link', { name: 'Biblioteca' }))

    expect(
      await screen.findByRole('heading', { name: 'No pudimos abrir esa página' }),
    ).toBeVisible()
    expect(screen.getByRole('button', { name: 'Salir de todos modos' })).toBeVisible()
  })
})
