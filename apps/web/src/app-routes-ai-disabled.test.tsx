import { screen, within } from '@testing-library/react'
import { useLocation } from 'react-router-dom'

function LocationProbe() {
  const location = useLocation()
  return <p data-testid="location">{location.pathname}</p>
}

async function renderAppWithAiCreationDisabled(route: string) {
  vi.stubEnv('VITE_AI_CREATION_ENABLED', 'false')
  vi.resetModules()
  const { default: App } = await import('@/App')
  const harness = await import('@/test/app-harness')
  harness.setAuthState(null)
  const { calls } = harness.stubApi({})

  harness.renderWithProviders(
    <>
      <App />
      <LocationProbe />
    </>,
    { route },
  )
  return { calls }
}

afterEach(() => {
  vi.unstubAllEnvs()
  vi.unstubAllGlobals()
  vi.restoreAllMocks()
})

describe('Create with AI disabled', () => {
  it('sends a direct visit to /create/ai to the landing page without calling the AI API', async () => {
    const { calls } = await renderAppWithAiCreationDisabled('/create/ai')

    expect(
      await screen.findByRole('link', { name: 'Continue without Spotify' }),
    ).toBeVisible()
    expect(
      screen.getByText(
        'Mix the artists and genres you love, or start from a song and see where it takes you.',
      ),
    ).toBeVisible()
    expect(
      screen.queryByText(/describe what you want to hear/i),
    ).not.toBeInTheDocument()
    expect(screen.getByTestId('location')).toHaveTextContent(/^\/$/)
    expect(calls.filter((call) => call.url.startsWith('/api/ai/'))).toEqual([])
  })

  it('hides the Create with AI navigation entry', async () => {
    await renderAppWithAiCreationDisabled('/create/mix')

    await screen.findByRole('heading', { name: 'What goes into your mix?' })
    const nav = screen.getByRole('navigation', { name: 'Create sections' })
    expect(
      within(nav)
        .getAllByRole('link')
        .map((link) => link.textContent),
    ).toEqual(['Mix', 'Discover'])
  })

  it('offers only Mix and Discover on the app home', async () => {
    await renderAppWithAiCreationDisabled('/create')

    await screen.findByRole('heading', {
      level: 1,
      name: 'What are we fusing today?',
    })
    const actions = screen.getByRole('list', { name: 'Ways to create' })
    expect(
      within(actions)
        .getAllByRole('link')
        .map((link) => link.getAttribute('href')),
    ).toEqual(['/create/mix', '/create/discover'])
    expect(screen.queryByRole('link', { name: /Create with AI/ })).toBeNull()
  })

  it('refuses a stored Create with AI return target', async () => {
    sessionStorage.setItem(
      'melofuse.appReturnTo',
      JSON.stringify({ target: '/create/ai', markedAt: Date.now() }),
    )
    await renderAppWithAiCreationDisabled('/create')

    expect(
      await screen.findByRole('heading', {
        name: 'What are we fusing today?',
      }),
    ).toBeVisible()
    expect(screen.getByTestId('location')).toHaveTextContent(/^\/create$/)
    expect(sessionStorage.getItem('melofuse.appReturnTo')).toBeNull()
  })
})
