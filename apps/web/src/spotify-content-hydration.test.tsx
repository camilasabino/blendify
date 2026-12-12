import { screen } from '@testing-library/react'
import { LibraryList } from '@/components/playlist/library-list'
import { StatsPage } from '@/pages/stats-page'
import {
  jsonResponse,
  renderWithProviders,
  setAuthState,
  stubApi,
  testUser,
} from '@/test/app-harness'
import { activePlaylist, emptyLibraryPage } from '@/test/playlist-fixtures'

const COVER_URL = 'https://mosaic.scdn.co/640/playlist-1'
const ARTIST_URL = 'https://i.scdn.co/image/sade'

const libraryPage = () =>
  jsonResponse({ ...emptyLibraryPage, playlists: [activePlaylist], total: 1 })

const usageStats = () =>
  jsonResponse({
    artistMixCount: 1,
    genreMixCount: 0,
    uniqueArtists: 1,
    uniqueGenres: 0,
    topArtists: [
      {
        seedKey: 'artist-1',
        name: 'Sade',
        useCount: 1,
        lastUsedAt: '2026-09-25T00:00:00.000Z',
      },
    ],
    topGenres: [],
  })

const rateLimited = () =>
  jsonResponse(
    { statusCode: 429, code: 'SPOTIFY_RATE_LIMITED', message: 'Slow down' },
    429,
  )

function render(page: 'library' | 'stats', routes: Parameters<typeof stubApi>[0]) {
  setAuthState(testUser)
  const api = stubApi(routes)
  const view = renderWithProviders(
    page === 'library' ? <LibraryList /> : <StatsPage />,
    { route: `/app/${page}` },
  )
  return { ...view, ...api }
}

afterEach(() => vi.unstubAllGlobals())

describe('Library covers', () => {
  it('loads covers after the library list', async () => {
    const { container, calls } = render('library', {
      'GET /api/playlists': libraryPage,
      'GET /api/playlists/covers': () =>
        jsonResponse({ covers: { 'playlist-1': COVER_URL } }),
    })

    await vi.waitFor(() => {
      expect(container.querySelector(`img[src="${COVER_URL}"]`)).not.toBeNull()
    })
    expect(calls.filter((call) => call.url.includes('/covers'))).toHaveLength(1)
  })

  it('still lists saved playlists when Spotify cannot provide covers', async () => {
    const { container, calls } = render('library', {
      'GET /api/playlists': libraryPage,
      'GET /api/playlists/covers': rateLimited,
    })

    await vi.waitFor(() => {
      expect(calls.some((call) => call.url.includes('/covers'))).toBe(true)
    })
    expect(screen.getByRole('button', { name: 'More actions' })).toBeVisible()
    expect(container.querySelector('img')).toBeNull()
  })
})

describe('Stats artist images', () => {
  it('adds artist photos to the stored counters', async () => {
    const { container } = render('stats', {
      'GET /api/stats': usageStats,
      'GET /api/stats/artist-images': () =>
        jsonResponse({ images: { 'artist-1': ARTIST_URL } }),
    })

    await vi.waitFor(() => {
      expect(container.querySelector(`img[src="${ARTIST_URL}"]`)).not.toBeNull()
    })
  })

  it('keeps the counters visible when Spotify cannot provide photos', async () => {
    const { container, calls } = render('stats', {
      'GET /api/stats': usageStats,
      'GET /api/stats/artist-images': rateLimited,
    })

    expect(await screen.findByText('Sade')).toBeVisible()
    await vi.waitFor(() => {
      expect(calls.some((call) => call.url.includes('/artist-images'))).toBe(true)
    })
    expect(container.querySelector('img:not([alt="Spotify"])')).toBeNull()
    expect(screen.queryByRole('alert')).toBeNull()
  })
})
