import { act, screen, waitFor } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import App from '@/App'
import { useLocaleStore } from '@/i18n/use-locale'
import { reloadPage } from '@/lib/runtime-recovery/reload-page'
import { RELOAD_STALL_MS } from '@/components/recovery/recovery-screen'
import { usePlaylistRunStore, type PlaylistRunSpec } from '@/stores/playlist-run-store'
import {
  jsonResponse,
  renderWithProviders,
  setAuthState,
  stubApi,
  testUser,
} from '@/test/app-harness'
import { jazzPreview } from '@/test/playlist-fixtures'

vi.mock('@/lib/runtime-recovery/reload-page', () => ({ reloadPage: vi.fn() }))

vi.mock('@/pages/library-page', () => ({
  get LibraryPage(): never {
    throw new TypeError(
      'Failed to fetch dynamically imported module: https://melofuse.app/assets/library-page-Ab12Cd34.js',
    )
  },
}))

vi.mock('@/pages/privacy-page', () => ({
  PrivacyPage: () => {
    throw new Error('Cannot read properties of undefined (reading "internalSecret")')
  },
}))

const mixSpec: PlaylistRunSpec = {
  feature: 'mix',
  mode: 'spotify',
  request: {
    kind: 'genre_mix',
    name: 'Jazz',
    description: '',
    genreIds: ['jazz'],
    popularity: 'balanced',
    tracksPerSeed: 1,
    orderMode: 'random',
  },
}

const TECHNICAL_TEXT =
  /Unexpected Application Error|Hey developer|internalSecret|dynamically imported|assets\/|at \w+ \(|<html/i

function renderApp(route: string) {
  return renderWithProviders(<App />, { route })
}

function expectNoTechnicalText() {
  expect(document.body.textContent).not.toMatch(TECHNICAL_TEXT)
}

beforeEach(() => {
  setAuthState(testUser, true, true)
  vi.spyOn(console, 'error').mockImplementation(() => {})
})

afterEach(() => {
  vi.useRealTimers()
  vi.unstubAllGlobals()
  vi.restoreAllMocks()
  vi.mocked(reloadPage).mockClear()
  useLocaleStore.getState().setLocale('en')
})

describe('unexpected render failures', () => {
  it('replaces a crashed page with a Melofuse screen free of technical detail', async () => {
    stubApi({})
    renderApp('/privacy')

    expect(
      await screen.findByRole('heading', { name: 'We couldn’t show this page' }),
    ).toBeVisible()
    expect(screen.getByRole('button', { name: 'Try again' })).toBeVisible()
    expect(screen.getByRole('link', { name: 'Back to Create' })).toBeVisible()
    expectNoTechnicalText()
  })

  it('offers a reload once trying again fails again, without calling the API', async () => {
    const user = userEvent.setup()
    const { calls } = stubApi({})
    renderApp('/privacy')

    await user.click(await screen.findByRole('button', { name: 'Try again' }))

    expect(await screen.findByRole('button', { name: 'Reload page' })).toBeVisible()
    expect(screen.queryByRole('button', { name: 'Try again' })).toBeNull()

    await user.click(screen.getByRole('button', { name: 'Reload page' }))
    expect(reloadPage).toHaveBeenCalledTimes(1)
    expect(calls.filter((call) => call.method !== 'GET')).toEqual([])
  })

  it('leaves the crashed page through Back to Create', async () => {
    const user = userEvent.setup()
    stubApi({})
    const { router } = renderApp('/privacy')

    await user.click(await screen.findByRole('link', { name: 'Back to Create' }))

    await waitFor(() => expect(router.state.location.pathname).toBe('/create'))
    expect(
      await screen.findByRole('heading', { name: 'What are we fusing today?' }),
    ).toBeVisible()
    expect(screen.queryByRole('heading', { name: 'We couldn’t show this page' })).toBeNull()
  })

  it.each([
    ['es', 'No pudimos mostrar esta página', 'Reintentar', 'Volver a Crear'],
    ['pt', 'Não conseguimos mostrar esta página', 'Tentar de novo', 'Voltar para Criar'],
  ] as const)('speaks %s', async (locale, title, retry, back) => {
    stubApi({})
    renderApp('/privacy')
    await screen.findByRole('heading', { name: 'We couldn’t show this page' })

    act(() => useLocaleStore.getState().setLocale(locale))

    expect(screen.getByRole('heading', { name: title })).toBeVisible()
    expect(screen.getByRole('button', { name: retry })).toBeVisible()
    expect(screen.getByRole('link', { name: back })).toBeVisible()
    expect(document.title).toContain(title)
  })
})

describe('a page that no longer exists after a deploy', () => {
  it('reloads once on its own and shows progress meanwhile', async () => {
    stubApi({})
    renderApp('/library')

    expect(await screen.findByText('Updating Melofuse…')).toBeVisible()
    expect(reloadPage).toHaveBeenCalledTimes(1)
    expectNoTechnicalText()
  })

  it('falls back to a manual reload when the automatic one did not happen', async () => {
    vi.useFakeTimers({ shouldAdvanceTime: true })
    stubApi({})
    renderApp('/library')
    await screen.findByText('Updating Melofuse…')

    await act(() => vi.advanceTimersByTimeAsync(RELOAD_STALL_MS))

    expect(
      await screen.findByRole('heading', { name: 'There’s a new version of Melofuse' }),
    ).toBeVisible()
    expect(screen.getByRole('button', { name: 'Reload page' })).toBeVisible()
  })

  it('does not reload in a loop when the new version cannot be loaded either', async () => {
    const user = userEvent.setup()
    stubApi({})
    sessionStorage.setItem('melofuse.versionReloadAt', String(Date.now()))
    renderApp('/library')

    expect(
      await screen.findByRole('heading', { name: 'There’s a new version of Melofuse' }),
    ).toBeVisible()
    expect(reloadPage).not.toHaveBeenCalled()

    await user.click(screen.getByRole('button', { name: 'Reload page' }))
    expect(reloadPage).toHaveBeenCalledTimes(1)
    expectNoTechnicalText()
  })

  it('recovers when the user navigates there from a loaded page', async () => {
    const user = userEvent.setup()
    stubApi({ 'GET /api/genres': () => jsonResponse({ genres: [] }) })
    sessionStorage.setItem('melofuse.versionReloadAt', String(Date.now()))
    renderApp('/create')
    await screen.findByRole('heading', { name: 'What are we fusing today?' })

    await user.click(screen.getByRole('link', { name: 'Library' }))

    expect(
      await screen.findByRole('heading', { name: 'There’s a new version of Melofuse' }),
    ).toBeVisible()
    expect(reloadPage).not.toHaveBeenCalled()
  })

  it('says the user is offline instead of blaming a new version', async () => {
    vi.spyOn(navigator, 'onLine', 'get').mockReturnValue(false)
    stubApi({})
    renderApp('/library')

    expect(await screen.findByRole('heading', { name: 'You’re offline' })).toBeVisible()
    expect(reloadPage).not.toHaveBeenCalled()
  })

  it('keeps a running generation and never reloads under it', async () => {
    const user = userEvent.setup()
    const { calls } = stubApi({})
    const started = usePlaylistRunStore.getState().begin(mixSpec)
    renderApp('/library')

    expect(
      await screen.findByText(/We haven’t reloaded because a Fuselist is still being created/),
    ).toBeVisible()
    expect(reloadPage).not.toHaveBeenCalled()
    expect(usePlaylistRunStore.getState().run?.id).toBe(started?.id)

    await user.click(screen.getByRole('button', { name: 'Reload page' }))
    expect(reloadPage).toHaveBeenCalledTimes(1)
    expect(calls.filter((call) => call.method !== 'GET')).toEqual([])
  })

  it('keeps an in-flight Spotify save untouched while the page is stale', async () => {
    const { calls } = stubApi({})
    const run = usePlaylistRunStore.getState().begin(mixSpec)!
    usePlaylistRunStore.getState().succeed(run.id, {
      mode: 'spotify',
      preview: jazzPreview(),
    })
    usePlaylistRunStore.getState().beginSave(run.id)
    renderApp('/library')

    await screen.findByText(/We haven’t reloaded/)

    expect(reloadPage).not.toHaveBeenCalled()
    expect(calls).toEqual([])
    expect(usePlaylistRunStore.getState().run?.id).toBe(run.id)
  })
})
