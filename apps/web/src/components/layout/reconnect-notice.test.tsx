import { screen } from '@testing-library/react'
import App from '@/App'
import { useLocaleStore } from '@/i18n/use-locale'
import {
  renderWithProviders,
  setAuthState,
  stubApi,
  testUser,
} from '@/test/app-harness'

afterEach(() => {
  vi.unstubAllGlobals()
})

function renderShell() {
  stubApi({})
  return renderWithProviders(<App />, { route: '/create/mix' })
}

describe('reconnect notice', () => {
  it('asks for a reconnect without announcing any deletion', async () => {
    setAuthState(testUser, true, true, true)
    renderShell()

    const alert = await screen.findByRole('alert')
    expect(alert).toHaveTextContent('Your Spotify connection is no longer valid.')
    expect(alert).not.toHaveTextContent(/delete/i)
    expect(
      screen.getAllByRole('button', { name: 'Connect Spotify' }).length,
    ).toBeGreaterThan(0)
  })

  it('follows the interface language', async () => {
    setAuthState(testUser, true, true, true)
    renderShell()
    await screen.findByRole('alert')

    useLocaleStore.getState().setLocale('es')

    expect(await screen.findByRole('alert')).toHaveTextContent(
      'Tu conexión con Spotify ya no es válida.',
    )
  })

  it('stays out of the way for a healthy connection', async () => {
    setAuthState(testUser, true, true)
    renderShell()

    await screen.findByRole('heading', { name: 'What goes into your mix?' })
    expect(screen.queryByRole('alert')).toBeNull()
  })
})
