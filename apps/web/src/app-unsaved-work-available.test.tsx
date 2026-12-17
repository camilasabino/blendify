import { screen, waitFor } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import App from '@/App'
import { reloadPage } from '@/lib/runtime-recovery/reload-page'
import { hasUnsavedWork } from '@/lib/runtime-recovery/unsaved-work'
import {
  jsonResponse,
  renderWithProviders,
  setAuthState,
  stubApi,
  testUser,
} from '@/test/app-harness'

vi.mock('@/lib/runtime-recovery/reload-page', () => ({ reloadPage: vi.fn() }))

vi.mock('@/pages/library-page', () => ({
  LibraryPage: () => <h1>Your Library</h1>,
}))

async function dirtyTheDiscoverForm(user: ReturnType<typeof userEvent.setup>) {
  await screen.findByRole('heading', { name: 'Your recipe' })
  await user.click(screen.getByRole('radio', { name: /Deep cuts/ }))
  await waitFor(() => expect(hasUnsavedWork()).toBe(true))
}

beforeEach(() => {
  setAuthState(testUser, true, true)
})

afterEach(() => {
  vi.mocked(reloadPage).mockClear()
})

describe('leaving a form with unsaved changes on an up-to-date build', () => {
  it('does not interrupt a user whose next page is available', async () => {
    const user = userEvent.setup()
    stubApi({ 'GET /api/genres': () => jsonResponse({ genres: [] }) })
    const { router } = renderWithProviders(<App />, { route: '/create/discover' })
    await dirtyTheDiscoverForm(user)

    await user.click(screen.getByRole('link', { name: 'Library' }))

    expect(await screen.findByRole('heading', { name: 'Your Library' })).toBeVisible()
    expect(router.state.location.pathname).toBe('/library')
    expect(screen.queryByRole('heading', { name: 'We couldn’t open that page' })).toBeNull()
    expect(reloadPage).not.toHaveBeenCalled()
  })
})
