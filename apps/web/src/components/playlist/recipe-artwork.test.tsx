import { fireEvent, screen, waitFor } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import type { PlaylistDetail, PlaylistGeneration } from '@melofuse/contracts'
import { DiscoverPlaylistForm } from '@/components/playlist/discover-playlist-form'
import { MixPlaylistForm } from '@/components/playlist/mix-playlist-form'
import {
  jsonResponse,
  ndjsonResponse,
  renderWithProviders,
  setAuthState,
  stubApi,
  type FetchCall,
  testUser,
} from '@/test/app-harness'
import { jazzPreview } from '@/test/playlist-fixtures'

const SADE = 'https://i.scdn.co/image/sade'
const PRINCE = 'https://i.scdn.co/image/prince'
const PORTISHEAD = 'https://i.scdn.co/image/portishead'
const DIAMOND = 'https://i.scdn.co/image/diamond'
const checkedAt = '2026-09-25T12:00:00.000Z'

const filters = {
  region: null,
  femaleVocals: false,
  releaseRange: null,
  excludeLive: false,
} as const

function detail(generation: PlaylistGeneration, id = 'playlist-1'): PlaylistDetail {
  return {
    id,
    name: 'Evening mix',
    description: 'Saved earlier',
    kind: generation.kind,
    seedCount: 1,
    trackCount: 8,
    totalDurationMs: 1_800_000,
    hasCover: false,
    createdAt: checkedAt,
    publication: { state: 'available', spotifyUrl: null, checkedAt },
    generation,
  }
}

function artistMix(
  seeds: { id: string; name: string }[] = [
    { id: 'sade', name: 'Sade' },
    { id: 'prince', name: 'Prince' },
  ],
): PlaylistGeneration {
  return {
    version: 2,
    kind: 'artist_mix',
    tracksPerSeed: 8,
    seeds,
    filters,
    popularity: 'balanced',
    orderMode: 'random',
    exclusions: { artists: [], tracks: [] },
    targetDurationMinutes: null,
  }
}

type ArtworkBody = { artistIds: string[]; trackIds: string[] }

function artworkCalls(calls: FetchCall[]) {
  return calls.filter((call) => call.url === '/api/catalog/artwork')
}

function deferredArtwork() {
  const pending: Array<{ body: ArtworkBody; resolve: (response: Response) => void }> = []
  return {
    pending,
    handler: (call: FetchCall) =>
      new Promise<Response>((resolve) => {
        pending.push({ body: call.body as ArtworkBody, resolve })
      }),
  }
}

function renderMix(route = '/create/mix?reuse=playlist-1') {
  setAuthState(testUser)
  return renderWithProviders(<MixPlaylistForm />, { route })
}

afterEach(() => {
  vi.unstubAllGlobals()
})

describe('lazy recipe artwork', () => {
  it('shows artist portraits in the form and the recipe panel from one lookup', async () => {
    const { calls } = stubApi({
      'GET /api/playlists/playlist-1': () => jsonResponse(detail(artistMix())),
      'POST /api/catalog/artwork': () =>
        jsonResponse({
          artists: { sade: SADE, prince: PRINCE },
          tracks: {},
        }),
    })

    renderMix()

    expect(await screen.findByRole('button', { name: 'Remove Sade' })).toBeVisible()
    const sadeChip = screen.getByRole('button', { name: 'Remove Sade' }).closest('li')
    expect(sadeChip?.querySelector('span.rounded-full')).toHaveTextContent('S')
    expect(screen.getByRole('button', { name: 'Generate preview' })).toBeEnabled()

    await waitFor(() => {
      expect(document.querySelectorAll(`img[src="${SADE}"]`).length).toBeGreaterThanOrEqual(2)
    })
    expect(document.querySelectorAll(`img[src="${PRINCE}"]`).length).toBeGreaterThanOrEqual(2)
    expect(
      screen.getByRole('img', { name: 'Artists in this recipe: Sade, Prince' }),
    ).toBeVisible()
    expect(screen.getByRole('link', { name: 'Open Sade in Spotify' })).toBeVisible()
    expect(artworkCalls(calls)).toHaveLength(1)
    expect(artworkCalls(calls)[0]?.body).toEqual({
      artistIds: ['sade', 'prince'],
      trackIds: [],
    })
    expect(calls.some((call) => call.url.includes('/api/previews'))).toBe(false)
    expect(calls.some((call) => call.url.includes('/api/artists'))).toBe(false)
    expect(calls.some((call) => call.url.includes('/similar'))).toBe(false)
    expect(calls.some((call) => call.method !== 'GET' && call.url.includes('/api/playlists'))).toBe(
      false,
    )
  })

  it('keeps initials when artwork is missing and still generates with the saved seed', async () => {
    const user = userEvent.setup()
    const { calls } = stubApi({
      'GET /api/playlists/playlist-1': () =>
        jsonResponse(
          detail(
            artistMix([
              { id: 'sade', name: 'Sade' },
              { id: 'missing', name: 'Missing Artist' },
            ]),
          ),
        ),
      'POST /api/catalog/artwork': () =>
        jsonResponse({ artists: { sade: SADE }, tracks: {} }),
      'POST /api/previews/mix': () =>
        ndjsonResponse({ type: 'result', playlist: jazzPreview() }),
    })
    renderMix()

    await waitFor(() => {
      expect(document.querySelector(`img[src="${SADE}"]`)).not.toBeNull()
    })
    const missing = screen.getByRole('button', { name: 'Remove Missing Artist' }).closest('li')
    expect(missing?.querySelector('img.object-cover')).toBeNull()
    expect(missing?.querySelector('span.rounded-full')).toHaveTextContent('M')

    await user.click(screen.getByRole('button', { name: 'Generate preview' }))

    expect(calls.find((call) => call.url === '/api/previews/mix')?.body).toMatchObject({
      kind: 'artist_mix',
      artistIds: ['sade', 'missing'],
      artists: [
        { id: 'sade', name: 'Sade', imageUrl: null },
        { id: 'missing', name: 'Missing Artist', imageUrl: null },
      ],
      tracksPerSeed: 8,
    })
  })

  it('keeps initials and an enabled generate action when Spotify rate limits artwork', async () => {
    const { calls } = stubApi({
      'GET /api/playlists/playlist-1': () => jsonResponse(detail(artistMix([{ id: 'sade', name: 'Sade' }]))),
      'POST /api/catalog/artwork': () =>
        jsonResponse(
          { statusCode: 429, code: 'SPOTIFY_RATE_LIMITED', message: 'Slow down' },
          429,
        ),
    })
    renderMix()

    expect(await screen.findByRole('button', { name: 'Remove Sade' })).toBeVisible()
    await waitFor(() => expect(artworkCalls(calls)).toHaveLength(1))
    const chip = screen.getByRole('button', { name: 'Remove Sade' }).closest('li')
    expect(chip?.querySelector('img.object-cover')).toBeNull()
    expect(chip?.querySelector('span.rounded-full')).toHaveTextContent('S')
    expect(screen.getByRole('button', { name: 'Generate preview' })).toBeEnabled()
    expect(screen.queryByRole('alert')).toBeNull()
    expect(artworkCalls(calls)).toHaveLength(1)
    expect(calls.some((call) => call.url.includes('/api/previews'))).toBe(false)
  })

  it('generates while artwork is still loading', async () => {
    const user = userEvent.setup()
    const artwork = deferredArtwork()
    const { calls } = stubApi({
      'GET /api/playlists/playlist-1': () => jsonResponse(detail(artistMix([{ id: 'sade', name: 'Sade' }]))),
      'POST /api/catalog/artwork': artwork.handler,
      'POST /api/previews/mix': () =>
        ndjsonResponse({ type: 'result', playlist: jazzPreview() }),
    })
    renderMix()

    expect(await screen.findByRole('button', { name: 'Remove Sade' })).toBeVisible()
    await waitFor(() => expect(artwork.pending).toHaveLength(1))
    expect(screen.getByRole('button', { name: 'Generate preview' })).toBeEnabled()
    await user.click(screen.getByRole('button', { name: 'Generate preview' }))
    expect(calls.some((call) => call.url === '/api/previews/mix')).toBe(true)
    expect(artwork.pending).toHaveLength(1)
  })

  it('ignores artwork for a recipe the listener already left', async () => {
    const artwork = deferredArtwork()
    stubApi({
      'GET /api/playlists/one': () =>
        jsonResponse(detail(artistMix([{ id: 'sade', name: 'Sade' }]), 'one')),
      'GET /api/playlists/two': () =>
        jsonResponse(
          detail(artistMix([{ id: 'portishead', name: 'Portishead' }]), 'two'),
        ),
      'POST /api/catalog/artwork': artwork.handler,
    })
    const { router } = renderMix('/create/mix?reuse=one')

    expect(await screen.findByRole('button', { name: 'Remove Sade' })).toBeVisible()
    await waitFor(() => expect(artwork.pending).toHaveLength(1))
    await router.navigate('/create/mix?reuse=two')
    expect(await screen.findByRole('button', { name: 'Remove Portishead' })).toBeVisible()
    expect(screen.queryByRole('button', { name: 'Remove Sade' })).not.toBeInTheDocument()

    artwork.pending[0]?.resolve(
      jsonResponse({ artists: { sade: SADE }, tracks: {} }),
    )
    await waitFor(() => expect(artwork.pending).toHaveLength(2))
    expect(screen.queryByRole('button', { name: 'Remove Sade' })).not.toBeInTheDocument()
    expect(document.querySelector(`img[src="${SADE}"]`)).toBeNull()
    const portishead = screen.getByRole('button', { name: 'Remove Portishead' }).closest('li')
    expect(portishead?.querySelector('span.rounded-full')).toHaveTextContent('P')

    artwork.pending[1]?.resolve(
      jsonResponse({ artists: { portishead: PORTISHEAD }, tracks: {} }),
    )
    await waitFor(() => {
      expect(document.querySelector(`img[src="${PORTISHEAD}"]`)).not.toBeNull()
    })
    expect(document.querySelector(`img[src="${SADE}"]`)).toBeNull()
  })

  it('does not restore a seed removed while its artwork is loading', async () => {
    const user = userEvent.setup()
    const artwork = deferredArtwork()
    const { calls } = stubApi({
      'GET /api/playlists/playlist-1': () => jsonResponse(detail(artistMix())),
      'POST /api/catalog/artwork': artwork.handler,
    })
    renderMix()

    expect(await screen.findByRole('button', { name: 'Remove Sade' })).toBeVisible()
    await waitFor(() => expect(artwork.pending).toHaveLength(1))
    await user.click(screen.getByRole('button', { name: 'Remove Sade' }))
    artwork.pending[0]?.resolve(
      jsonResponse({ artists: { sade: SADE, prince: PRINCE }, tracks: {} }),
    )

    await waitFor(() => {
      expect(document.querySelector(`img[src="${PRINCE}"]`)).not.toBeNull()
    })
    expect(screen.queryByRole('button', { name: 'Remove Sade' })).not.toBeInTheDocument()
    expect(document.querySelector(`img[src="${SADE}"]`)).toBeNull()
    expect(artworkCalls(calls)).toHaveLength(1)
    expect(artworkCalls(calls)[0]?.body).toEqual({
      artistIds: ['sade', 'prince'],
      trackIds: [],
    })
  })

  it('falls back to the initial when a returned image fails to load', async () => {
    stubApi({
      'GET /api/playlists/playlist-1': () =>
        jsonResponse(detail(artistMix([{ id: 'sade', name: 'Sade' }]))),
      'POST /api/catalog/artwork': () =>
        jsonResponse({ artists: { sade: SADE }, tracks: {} }),
    })
    renderMix()

    await waitFor(() => {
      expect(document.querySelector(`img[src="${SADE}"]`)).not.toBeNull()
    })
    for (const image of document.querySelectorAll(`img[src="${SADE}"]`)) {
      fireEvent.error(image)
    }

    const chip = screen.getByRole('button', { name: 'Remove Sade' }).closest('li')
    expect(chip?.querySelector('img.object-cover')).toBeNull()
    expect(chip?.querySelector('span.rounded-full')).toHaveTextContent('S')
    expect(document.querySelector(`img[src="${SADE}"]`)).toBeNull()
  })

  it('loads a discover artist portrait without searching or generating', async () => {
    const { calls } = stubApi({
      'GET /api/playlists/playlist-2': () =>
        jsonResponse(
          detail(
            {
              version: 2,
              kind: 'discover_artist',
              targetTrackCount: 20,
              seed: { id: 'sade', name: 'Sade' },
              filters,
              popularity: 'balanced',
              orderMode: 'random',
              exclusions: { artists: [], tracks: [] },
              targetDurationMinutes: null,
            },
            'playlist-2',
          ),
        ),
      'POST /api/catalog/artwork': () =>
        jsonResponse({ artists: { sade: SADE }, tracks: {} }),
    })
    setAuthState(testUser)
    renderWithProviders(<DiscoverPlaylistForm />, { route: '/create/discover?reuse=playlist-2' })

    expect(await screen.findByRole('button', { name: 'Remove Sade' })).toBeVisible()
    await waitFor(() => {
      expect(document.querySelectorAll(`img[src="${SADE}"]`).length).toBeGreaterThanOrEqual(2)
    })
    expect(artworkCalls(calls)).toEqual([
      expect.objectContaining({
        body: { artistIds: ['sade'], trackIds: [] },
      }),
    ])
    expect(calls.some((call) => call.url.includes('/api/artists/search'))).toBe(false)
    expect(calls.some((call) => call.url.includes('/api/previews'))).toBe(false)
    expect(screen.getByRole('button', { name: 'Generate preview' })).toBeEnabled()
  })

  it('loads discover track artwork by id', async () => {
    const { calls } = stubApi({
      'GET /api/playlists/playlist-3': () =>
        jsonResponse(
          detail(
            {
              version: 2,
              kind: 'discover_track',
              targetTrackCount: 18,
              seed: {
                id: 'track-1',
                name: 'Smooth Operator',
                artistId: 'sade',
                artistName: 'Sade',
              },
              filters,
              popularity: 'balanced',
              orderMode: 'random',
              exclusions: { artists: [], tracks: [] },
              targetDurationMinutes: null,
            },
            'playlist-3',
          ),
        ),
      'POST /api/catalog/artwork': () =>
        jsonResponse({ artists: {}, tracks: { 'track-1': DIAMOND } }),
    })
    setAuthState(testUser)
    renderWithProviders(<DiscoverPlaylistForm />, { route: '/create/discover?reuse=playlist-3' })

    expect(await screen.findByRole('button', { name: 'Remove Smooth Operator' })).toBeVisible()
    await waitFor(() => {
      expect(document.querySelectorAll(`img[src="${DIAMOND}"]`).length).toBeGreaterThanOrEqual(2)
    })
    expect(artworkCalls(calls)[0]?.body).toEqual({
      artistIds: [],
      trackIds: ['track-1'],
    })
    expect(calls.some((call) => call.url.includes('/api/tracks/search'))).toBe(false)
    expect(calls.some((call) => call.url.includes('/api/previews'))).toBe(false)
  })
})
