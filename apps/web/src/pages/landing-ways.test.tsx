import { screen, within } from '@testing-library/react'
import App from '@/App'
import { useLocaleStore } from '@/i18n/use-locale'
import {
  ACCEPTED_TERMS,
  jsonResponse,
  renderWithProviders,
  setAuthState,
  stubApi,
} from '@/test/app-harness'

beforeEach(() => {
  setAuthState(null)
  stubApi({ 'GET /api/auth/me': () => jsonResponse({ terms: ACCEPTED_TERMS, user: null }) })
})

afterEach(() => {
  vi.unstubAllGlobals()
  vi.restoreAllMocks()
})

describe('Ways to start on the landing page', () => {
  it.each([
    [
      'en',
      'Ways to start',
      ['Mix', 'Discover', 'Create with AI'],
      /Up to \d+ artists or \d+ genres|One artist or one song/,
    ],
    [
      'es',
      'Formas de empezar',
      ['Mezclar', 'Descubrir', 'Crear con IA'],
      /Hasta \d+ artistas o \d+ géneros|^Un artista o una canción$/,
    ],
    [
      'pt',
      'Jeitos de começar',
      ['Misturar', 'Descobrir', 'Criar com IA'],
      /Até \d+ artistas ou \d+ gêneros|^Um artista ou uma música$/,
    ],
  ] as const)('shows each method without its limits in %s', async (locale, title, labels, limits) => {
    renderWithProviders(<App />, { route: '/' })
    useLocaleStore.setState({ locale })

    const section = await screen.findByRole('region', { name: title })
    const headings = within(section).getAllByRole('heading', { level: 3 })

    expect(headings.map((heading) => heading.textContent)).toEqual(labels)
    expect(within(section).queryByText(limits)).not.toBeInTheDocument()
  })
})
