import { act, screen, waitFor, within } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { useLocaleStore } from '@/i18n/use-locale'
import {
  readStoredAiSession,
  writeStoredAiSession,
} from '@/lib/ai-session-storage'
import { usePlaylistRunStore } from '@/stores/playlist-run-store'
import {
  jsonResponse,
  renderWithProviders,
  setAuthState,
  stubApi,
  testUser,
} from '@/test/app-harness'
import { activePlaylist, emptyLibraryPage } from '@/test/playlist-fixtures'
import { AppHomePage } from './app-home-page'

const mixSpec = {
  mode: 'spotify',
  feature: 'mix',
  request: { kind: 'artist', artistIds: ['artist-1'] },
} as never

function renderHome() {
  return renderWithProviders(<AppHomePage />, { route: '/create' })
}

function stubLibrary(playlists: unknown[] = []) {
  return stubApi({
    'GET /api/playlists': () =>
      jsonResponse(
        playlists.length > 0
          ? {
              ...emptyLibraryPage,
              playlists,
              total: playlists.length,
              limit: 3,
            }
          : emptyLibraryPage,
      ),
  })
}

function methodLinks(name: string) {
  return within(screen.getByRole('list', { name }))
    .getAllByRole('link')
    .map((link) => link.getAttribute('href'))
}

afterEach(() => {
  useLocaleStore.getState().setLocale('en')
  sessionStorage.clear()
  usePlaylistRunStore.getState().discard()
  vi.unstubAllGlobals()
})

describe('Create home', () => {
  describe('Guest Mode', () => {
    beforeEach(() => {
      setAuthState(null)
    })

    it('leads with the three creation paths at equal weight', () => {
      renderHome()

      expect(
        screen.getByRole('heading', {
          level: 1,
          name: 'What are we fusing today?',
        }),
      ).toBeVisible()
      expect(methodLinks('Ways to create')).toEqual([
        '/create/mix',
        '/create/discover',
        '/create/ai',
      ])
      expect(
        screen.getByRole('link', { name: /Fuse the artists or genres you love/ }),
      ).toHaveAttribute('href', '/create/mix')
      expect(
        screen.getByRole('link', {
          name: /Tell us what you want to hear/,
        }),
      ).toHaveAttribute('href', '/create/ai')
    })

    it('presents each method with its symbol, title and description only', () => {
      renderHome()

      const methods = within(
        screen.getByRole('list', { name: 'Ways to create' }),
      ).getAllByRole('link')
      expect(methods.map((method) => method.textContent)).toEqual([
        'MixFuse the artists or genres you love.',
        'DiscoverFollow one artist or song to the music around it.',
        'Create with AITell us what you want to hear.',
      ])
      for (const method of methods) {
        expect(method).toHaveClass('group', 'bg-tile', 'hover:bg-tile-hover')
        expect(method.querySelectorAll('svg g[data-layer]')).toHaveLength(3)
      }
    })

    it('has no eyebrow above the headline', () => {
      renderHome()

      expect(
        screen.getByRole('heading', { level: 1 }).previousElementSibling,
      ).toBeNull()
    })

    it('invites connecting Spotify as a secondary action, without Library or Stats shortcuts', () => {
      renderHome()

      const invitation = screen.getByRole('region', {
        name: 'Want to save playlists straight to Spotify?',
      })
      expect(
        within(invitation).getByRole('button', { name: 'Connect Spotify' }),
      ).toBeVisible()
      expect(screen.queryByRole('link', { name: /Library/ })).toBeNull()
      expect(screen.queryByRole('link', { name: /Stats/ })).toBeNull()
      expect(screen.queryByText('Recently saved')).toBeNull()
    })

    it('keeps every card a single link with an accessible name', () => {
      renderHome()

      for (const card of screen.getAllByRole('link')) {
        expect(card.querySelectorAll('a, button')).toHaveLength(0)
        expect(card).toHaveAccessibleName()
      }
    })
  })

  describe('Spotify Mode', () => {
    beforeEach(() => {
      setAuthState(testUser)
    })

    it('keeps the creation paths and drops the Library and Stats shortcuts', async () => {
      const { calls } = stubLibrary()
      renderHome()

      expect(methodLinks('Ways to create')).toEqual([
        '/create/mix',
        '/create/discover',
        '/create/ai',
      ])
      expect(screen.queryByText('Also in Melofuse')).toBeNull()
      expect(screen.queryByRole('link', { name: /Stats/ })).toBeNull()
      expect(
        screen.queryByRole('button', { name: 'Connect Spotify' }),
      ).toBeNull()
      expect(
        screen.getByText(
          /nothing becomes a playlist on Spotify until you save it/,
        ),
      ).toBeVisible()
      await waitFor(() => {
        expect(calls).toHaveLength(1)
      })
    })

    describe('welcome', () => {
      afterEach(() => {
        localStorage.clear()
      })

      const heading = () => screen.getByRole('heading', { level: 1 })

      it.each([
        ['en', 'Welcome, Melofuser.'],
        ['es', 'Te damos la bienvenida, Melofuser.'],
        ['pt', 'Boas-vindas, Melofuser.'],
      ] as const)('greets above the headline in %s while the Library is empty', async (locale, text) => {
        stubLibrary()
        renderHome()
        act(() => {
          useLocaleStore.getState().setLocale(locale)
        })

        const greeting = await screen.findByText(text)
        expect(heading().previousElementSibling).toBe(greeting)
        expect(heading()).not.toHaveTextContent('Melofuser')
      })

      it('does not greet while the Library is loading', () => {
        stubApi({ 'GET /api/playlists': () => new Promise<Response>(() => {}) })
        renderHome()

        expect(heading().previousElementSibling).toBeNull()
      })

      it('does not greet when the Library has saved playlists', async () => {
        stubLibrary([activePlaylist])
        renderHome()

        await screen.findByRole('region', { name: 'Recently saved' })
        expect(screen.queryByText('Welcome, Melofuser.')).toBeNull()
      })

      it('does not greet when the Library could not be loaded', async () => {
        const { calls } = stubApi({
          'GET /api/playlists': () => jsonResponse({ error: 'unavailable' }, 503),
        })
        renderHome()

        await waitFor(() => {
          expect(calls).toHaveLength(1)
        })
        expect(screen.queryByText('Welcome, Melofuser.')).toBeNull()
      })

      it('does not greet when saving to the Library is turned off', async () => {
        localStorage.setItem('melofuse.persistToLibrary', 'false')
        const { calls } = stubLibrary()
        renderHome()

        await waitFor(() => {
          expect(calls).toHaveLength(1)
        })
        expect(screen.queryByText('Welcome, Melofuser.')).toBeNull()
      })

      it('does not add a second Library request', async () => {
        const { calls } = stubLibrary()
        renderHome()

        await screen.findByText('Welcome, Melofuser.')
        expect(calls).toHaveLength(1)
      })
    })

    it('lists the latest saved playlists with a single link to the Library', async () => {
      const { calls } = stubLibrary([activePlaylist])
      renderHome()

      const section = await screen.findByRole('region', {
        name: 'Recently saved',
      })
      expect(within(section).getAllByRole('listitem')).toHaveLength(1)
      expect(within(section).getByText('Evening mix')).toBeVisible()
      expect(
        within(section).getByRole('link', { name: 'View Library' }),
      ).toHaveAttribute('href', '/library')
      expect(calls.map((call) => call.url)).toEqual([
        '/api/playlists?limit=3&offset=0',
      ])
    })

    it('shows the stored cover on a first visit without asking Spotify', async () => {
      const { calls } = stubLibrary([{ ...activePlaylist, hasCover: true }])
      renderHome()

      const section = await screen.findByRole('region', {
        name: 'Recently saved',
      })
      const image = section.querySelector('img')
      expect(image).toHaveAttribute(
        'src',
        'http://127.0.0.1:3000/api/playlists/playlist-1/cover',
      )
      expect(calls.map((call) => call.url)).toEqual([
        '/api/playlists?limit=3&offset=0',
      ])
      expect(calls.some((call) => call.url.includes('spotify'))).toBe(false)
      expect(
        calls.some((call) => call.url.includes('/api/catalog/artwork')),
      ).toBe(false)
    })

    it('draws the shared fallback when the creation has no cover', async () => {
      const { calls } = stubLibrary([activePlaylist])
      renderHome()

      const section = await screen.findByRole('region', {
        name: 'Recently saved',
      })
      expect(section.querySelector('img')).toBeNull()
      expect(section.querySelector('svg circle')).not.toBeNull()
      expect(calls.map((call) => call.url)).toEqual([
        '/api/playlists?limit=3&offset=0',
      ])
    })

    it('stays quiet when nothing is saved yet', async () => {
      const { calls } = stubLibrary()
      renderHome()

      await waitFor(() => {
        expect(calls).toHaveLength(1)
      })
      expect(
        screen.queryByRole('region', { name: 'Recently saved' }),
      ).toBeNull()
    })

    it('stays quiet when the library request fails', async () => {
      const { calls } = stubApi({
        'GET /api/playlists': () =>
          jsonResponse(
            { statusCode: 500, code: 'INTERNAL', message: 'x' },
            500,
          ),
      })
      renderHome()

      await waitFor(() => {
        expect(calls).toHaveLength(1)
      })
      expect(
        screen.queryByRole('region', { name: 'Recently saved' }),
      ).toBeNull()
      expect(methodLinks('Ways to create')).toHaveLength(3)
    })
  })

  describe('resuming', () => {
    beforeEach(() => {
      setAuthState(testUser)
      stubLibrary()
    })

    it('shows nothing to resume on a first visit', () => {
      renderHome()

      expect(
        screen.queryByRole('region', { name: 'Playlist creation' }),
      ).toBeNull()
      expect(
        screen.queryByRole('region', { name: 'Your Create with AI request' }),
      ).toBeNull()
    })

    it('offers the stored Create with AI request', () => {
      writeStoredAiSession({
        sessionId: 'session-id',
        accessKey: 'access-key',
        prompt: 'Upbeat songs for a long run',
        playlistTitle: null,
        removedPositions: [],
        curatedResult: null,
      })
      renderHome()

      const resume = screen.getByRole('region', {
        name: 'Your Create with AI request',
      })
      expect(
        within(resume).getByText('Upbeat songs for a long run'),
      ).toBeVisible()
      expect(
        within(resume).getByRole('link', { name: 'Continue' }),
      ).toHaveAttribute('href', '/create/ai')
    })

    it('hides an acknowledged Create with AI preview notice without clearing the draft', async () => {
      const user = userEvent.setup()
      writeStoredAiSession({
        sessionId: 'session-id',
        accessKey: 'access-key',
        prompt: 'Upbeat songs for a long run',
        playlistTitle: 'Night run',
        removedPositions: [],
        curatedResult: null,
        homeNotice: {
          kind: 'preview',
          noticeId: 'preview:Night run',
          seen: false,
        },
      })
      renderHome()

      const resume = screen.getByRole('region', {
        name: 'Your Create with AI request',
      })
      await user.click(within(resume).getByRole('button', { name: 'Close' }))

      expect(
        screen.queryByRole('region', { name: 'Your Create with AI request' }),
      ).toBeNull()
      expect(readStoredAiSession()).toMatchObject({
        sessionId: 'session-id',
        prompt: 'Upbeat songs for a long run',
        playlistTitle: 'Night run',
        removedPositions: [],
        curatedResult: null,
        homeNotice: {
          kind: 'preview',
          noticeId: 'preview:Night run',
          seen: true,
        },
      })
    })

    it('does not resurface an already viewed Create with AI preview', () => {
      writeStoredAiSession({
        sessionId: 'session-id',
        accessKey: 'access-key',
        prompt: 'Upbeat songs for a long run',
        playlistTitle: null,
        removedPositions: [],
        curatedResult: null,
        homeNotice: {
          kind: 'preview',
          noticeId: 'preview:ready',
          seen: true,
        },
      })
      renderHome()

      expect(
        screen.queryByRole('region', { name: 'Your Create with AI request' }),
      ).toBeNull()
    })

    it('resumes a Mix still being built and links back to it', () => {
      usePlaylistRunStore.getState().begin(mixSpec)
      renderHome()

      const resume = screen.getByRole('region', { name: 'Playlist creation' })
      expect(within(resume).getByText('Creating your Mix')).toBeVisible()
      expect(
        within(resume).getByRole('link', { name: 'View progress' }),
      ).toHaveAttribute('href', '/create/mix')
      expect(within(resume).queryByRole('button', { name: 'Close' })).toBeNull()
    })

    it('lets a finished run be dismissed', async () => {
      const user = userEvent.setup()
      const run = usePlaylistRunStore.getState().begin(mixSpec)
      act(() => {
        usePlaylistRunStore.getState().fail(run!.id, new Error('failed'))
      })
      renderHome()

      const resume = screen.getByRole('region', { name: 'Playlist creation' })
      await user.click(within(resume).getByRole('button', { name: 'Close' }))

      expect(
        screen.queryByRole('region', { name: 'Playlist creation' }),
      ).toBeNull()
    })
  })

  describe('while the session is still unknown', () => {
    it('shows the creation paths without guessing the account mode', () => {
      stubLibrary()
      setAuthState(null, false)
      renderHome()

      expect(methodLinks('Ways to create')).toHaveLength(3)
      expect(
        screen.queryByRole('button', { name: 'Connect Spotify' }),
      ).toBeNull()
      expect(screen.queryByText('Recently saved')).toBeNull()
    })
  })

  describe('restricted access', () => {
    it('explains the limit and keeps the methods as information, not dead ends', () => {
      setAuthState(null, true, false)
      renderHome()

      expect(screen.getByText(/authorized for this integration/)).toBeVisible()
      const methods = screen.getByRole('list', { name: 'Ways to create' })
      expect(within(methods).getAllByRole('listitem')).toHaveLength(3)
      expect(within(methods).queryByRole('link')).toBeNull()
      expect(methods.querySelector('.group, .hover\\:bg-tile-hover')).toBeNull()
      expect(
        screen.queryByRole('region', { name: 'Playlist creation' }),
      ).toBeNull()
      expect(screen.queryByText('Recently saved')).toBeNull()
    })
  })

  describe('translations', () => {
    beforeEach(() => {
      setAuthState(null)
    })

    it('asks the question in Spanish', () => {
      renderHome()
      act(() => {
        useLocaleStore.getState().setLocale('es')
      })

      expect(
        screen.getByRole('heading', { level: 1, name: '¿Qué fusionamos hoy?' }),
      ).toBeVisible()
      expect(methodLinks('Formas de crear')).toHaveLength(3)
      expect(screen.queryByText(/Hasta \d+ artistas/)).toBeNull()
    })

    it('asks the question in Brazilian Portuguese', () => {
      renderHome()
      act(() => {
        useLocaleStore.getState().setLocale('pt')
      })

      expect(
        screen.getByRole('heading', {
          level: 1,
          name: 'O que vamos unir hoje?',
        }),
      ).toBeVisible()
      expect(methodLinks('Formas de criar')).toHaveLength(3)
      expect(screen.queryByText(/Até \d+ artistas/)).toBeNull()
    })
  })
})
