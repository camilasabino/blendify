import { fireEvent, screen, waitFor } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { useLocation } from 'react-router-dom'
import type { PlaylistDetail, PlaylistGeneration } from '@melofuse/contracts'
import { DiscoverPlaylistForm } from '@/components/playlist/discover-playlist-form'
import { MixPlaylistForm } from '@/components/playlist/mix-playlist-form'
import { usePlaylistRunStore } from '@/stores/playlist-run-store'
import {
  jsonResponse,
  ndjsonResponse,
  renderWithProviders,
  setAuthState,
  stubApi,
  testUser,
} from '@/test/app-harness'
import { guestJazzPlaylist, jazzPreview, jazzTrack } from '@/test/playlist-fixtures'

const checkedAt = '2026-09-25T12:00:00.000Z'

const baseFilters = {
  region: null,
  femaleVocals: false,
  releaseRange: { fromYear: 1990, toYear: 1999 },
  excludeLive: true,
} as const

function detail(
  generation: PlaylistGeneration,
  publication: PlaylistDetail['publication']['state'] = 'available',
  id = 'playlist-1',
): PlaylistDetail {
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
    publication: { state: publication, spotifyUrl: null, checkedAt },
    generation,
  }
}

function artistGeneration(): Extract<PlaylistGeneration, { kind: 'artist_mix' }> {
  return {
    version: 2,
    kind: 'artist_mix',
    tracksPerSeed: 8,
    seeds: [
      { id: 'sade', name: 'Sade' },
      { id: 'missing', name: 'Missing Artist' },
    ],
    filters: baseFilters,
    popularity: 'rarities',
    orderMode: 'artist',
    exclusions: {
      artists: ['Radiohead'],
      tracks: [{ title: 'Creep', artist: 'Radiohead' }],
    },
    targetDurationMinutes: 45,
  }
}

function renderMix(route = '/create/mix?reuse=playlist-1') {
  setAuthState(testUser)
  return renderWithProviders(<MixPlaylistForm />, { route })
}

afterEach(() => {
  vi.unstubAllGlobals()
})

describe('recipe reuse forms', () => {
  it.each(['available', 'absent', 'not_found', 'unknown'] as const)(
    'hydrates an %s creation from the URL without generating',
    async (state) => {
      const { calls } = stubApi({
        'GET /api/playlists/playlist-1': () => jsonResponse(detail(artistGeneration(), state)),
      })

      renderMix()

      expect(await screen.findByRole('button', { name: 'Remove Sade' })).toBeVisible()
      expect(screen.getByRole('button', { name: 'Remove Missing Artist' })).toBeVisible()
      expect(screen.getByText(/These settings come from a saved recipe/)).toBeVisible()
      expect(screen.getByRole('slider', { name: 'Songs per artist' })).toHaveValue('8')
      expect(screen.getByRole('radio', { name: 'Lesser-known' })).toBeChecked()
      expect(screen.getByText(/Target length is 45 minutes/)).toBeVisible()
      expect(screen.getByRole('button', { name: 'Remove Radiohead' })).toBeVisible()
      expect(calls.some((call) => call.url.includes('/api/previews'))).toBe(false)
      expect(calls.some((call) => call.url.includes('/api/artists'))).toBe(false)
      expect(calls.some((call) => call.url.includes('/api/ai'))).toBe(false)

      const chip = screen.getByRole('button', { name: 'Remove Sade' }).closest('li')
      expect(chip?.querySelector('img.object-cover')).toBeNull()
      expect(chip?.querySelector('span.rounded-full')).toHaveTextContent('S')
    },
  )

  it('keeps edits when the recipe is refetched and clears them when reuse ends', async () => {
    const { calls } = stubApi({
      'GET /api/playlists/playlist-1': () => jsonResponse(detail(artistGeneration())),
    })
    const { queryClient } = renderMix()
    const user = userEvent.setup()

    await screen.findByRole('button', { name: 'Remove Sade' })
    await user.click(screen.getByRole('radio', { name: 'Popular' }))
    const reads = () => calls.filter((call) => call.url === '/api/playlists/playlist-1').length
    const before = reads()
    await queryClient.invalidateQueries({ queryKey: ['playlist-recipe'] })
    await waitFor(() => expect(reads()).toBeGreaterThan(before))
    expect(screen.getByRole('radio', { name: 'Popular' })).toBeChecked()
    expect(screen.getByRole('button', { name: 'Remove Sade' })).toBeVisible()

    await user.click(screen.getByRole('button', { name: 'Start without this recipe' }))

    expect(screen.queryByText(/These settings come from a saved recipe/)).not.toBeInTheDocument()
    expect(screen.queryByRole('button', { name: 'Remove Sade' })).not.toBeInTheDocument()
    expect(screen.getByRole('slider', { name: 'Songs per artist' })).toHaveValue('10')
  })

  it('replaces the previous recipe when the reuse id changes', async () => {
    stubApi({
      'GET /api/playlists/one': () =>
        jsonResponse(detail(artistGeneration(), 'available', 'one')),
      'GET /api/playlists/two': () =>
        jsonResponse(
          detail(
            {
              ...artistGeneration(),
              seeds: [{ id: 'portishead', name: 'Portishead' }],
              tracksPerSeed: 4,
              targetDurationMinutes: null,
              exclusions: { artists: [], tracks: [] },
            },
            'available',
            'two',
          ),
        ),
    })
    const { router } = renderMix('/create/mix?reuse=one')

    expect(await screen.findByRole('button', { name: 'Remove Sade' })).toBeVisible()
    await router.navigate('/create/mix?reuse=two')

    expect(await screen.findByRole('button', { name: 'Remove Portishead' })).toBeVisible()
    expect(screen.queryByRole('button', { name: 'Remove Sade' })).not.toBeInTheDocument()
    expect(screen.getByRole('slider', { name: 'Songs per artist' })).toHaveValue('4')

    await router.navigate(-1)
    expect(await screen.findByRole('button', { name: 'Remove Sade' })).toBeVisible()
    expect(screen.queryByRole('button', { name: 'Remove Portishead' })).not.toBeInTheDocument()
  })

  it('does not hydrate a recipe whose kind belongs on Discover', async () => {
    stubApi({
      'GET /api/playlists/playlist-2': () =>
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
              filters: {
                region: null,
                femaleVocals: false,
                releaseRange: null,
                excludeLive: false,
              },
              popularity: 'balanced',
              orderMode: 'random',
              exclusions: { artists: [], tracks: [] },
              targetDurationMinutes: null,
            },
            'not_found',
            'playlist-2',
          ),
        ),
    })
    setAuthState(testUser)
    const { router } = renderWithProviders(<RecipeSurfaces />, {
      route: '/create/mix?reuse=playlist-2',
    })

    expect((await screen.findAllByText('Smooth Operator')).length).toBeGreaterThan(0)
    expect(router.state.location.pathname).toBe('/create/discover')
    expect(router.state.location.search).toBe('?reuse=playlist-2')
    expect(screen.queryByRole('radio', { name: 'Artists' })).not.toBeInTheDocument()
  })

  it('marks a genre that left the catalog and does not send it', async () => {
    const user = userEvent.setup()
    const { calls } = stubApi({
      'GET /api/genres': () => jsonResponse({ genres: [{ id: 'jazz', name: 'Jazz' }] }),
      'GET /api/playlists/playlist-1': () =>
        jsonResponse(
          detail({
            version: 2,
            kind: 'genre_mix',
            tracksPerSeed: 30,
            seeds: [
              { id: 'jazz', name: 'Jazz' },
              { id: 'jazz-old', name: 'Jazz' },
            ],
            filters: {
              region: 'brazilian',
              femaleVocals: true,
              releaseRange: null,
              excludeLive: false,
            },
            popularity: 'balanced',
            orderMode: 'title',
            exclusions: { artists: ['Daft Punk'], tracks: [] },
            targetDurationMinutes: 60,
          }),
        ),
      'POST /api/previews/mix': () =>
        ndjsonResponse({ type: 'result', playlist: jazzPreview() }),
    })
    renderMix()

    expect(await screen.findByText('No longer available')).toBeVisible()
    expect(screen.getAllByText('Jazz').length).toBeGreaterThan(1)
    await user.click(screen.getByRole('button', { name: 'Remove Daft Punk' }))
    await user.click(screen.getByRole('button', { name: 'Generate preview' }))

    const post = calls.find((call) => call.url === '/api/previews/mix')
    expect(post?.body).toMatchObject({
      kind: 'genre_mix',
      genreIds: ['jazz'],
      tracksPerSeed: 30,
      targetDurationMinutes: 60,
      exclusions: { artists: [], tracks: [] },
      filters: { region: 'brazilian', femaleVocals: true, excludeLive: false },
    })
    const body = post?.body as { genreIds: string[]; name: string }
    expect(body.name).not.toBe('Evening mix')
    expect(body.genreIds).not.toContain('jazz-old')
    expect(calls.some((call) => call.url.includes('/api/catalog/artwork'))).toBe(false)
    expect(calls.some((call) => call.url.includes('/api/artists'))).toBe(false)
    expect(calls.some((call) => call.url.includes('/api/tracks'))).toBe(false)
  })

  it('drops the target duration when the song count is edited, and reports an unresolved seed', async () => {
    const user = userEvent.setup()
    const { calls } = stubApi({
      'GET /api/playlists/playlist-1': () => jsonResponse(detail(artistGeneration())),
      'POST /api/previews/mix': () =>
        ndjsonResponse({
          type: 'result',
          playlist: jazzPreview({
            playlist: {
              name: 'Melofuse · Mix · Sade',
              description: 'Made with Melofuse.',
              generation: {
                ...artistGeneration(),
                seeds: [{ id: 'sade', name: 'Sade' }],
                exclusions: { artists: ['Radiohead'], tracks: [] },
              },
              seeds: [{ type: 'artist', id: 'sade', name: 'Sade' }],
              tracks: [jazzTrack],
            },
          }),
        }),
    })
    renderMix()

    expect(await screen.findByText(/Target length is 45 minutes/)).toBeVisible()
    fireEvent.change(screen.getByRole('slider', { name: 'Songs per artist' }), {
      target: { value: '6' },
    })
    expect(screen.getByText('Target length removed. The song count is now the limit.')).toBeVisible()
    await user.click(screen.getByRole('button', { name: 'Generate preview' }))

    await screen.findByText(/Couldn’t use Missing Artist/)
    expect(calls.find((call) => call.url === '/api/previews/mix')?.body).toMatchObject({
      tracksPerSeed: 6,
      targetDurationMinutes: null,
      artistIds: ['sade', 'missing'],
    })
  })

  it('shows a clear error for an unknown recipe and does not fill the form', async () => {
    stubApi({
      'GET /api/playlists/missing': () =>
        jsonResponse(
          { statusCode: 400, code: 'PLAYLIST_NOT_FOUND', message: 'Playlist not found' },
          400,
        ),
    })
    renderMix('/create/mix?reuse=missing')

    expect(await screen.findByText('This recipe isn’t available.')).toBeVisible()
    expect(screen.queryByRole('button', { name: 'Generate preview' })).not.toBeInTheDocument()
  })

  it('leaves an in-progress generation in place while the recipe loads', async () => {
    stubApi({
      'GET /api/playlists/playlist-1': () => jsonResponse(detail(artistGeneration())),
    })
    usePlaylistRunStore.getState().begin({
      feature: 'mix',
      mode: 'spotify',
      request: {
        kind: 'artist_mix',
        name: 'Earlier',
        description: '',
        artistIds: ['earlier'],
        tracksPerSeed: 1,
        popularity: 'balanced',
        orderMode: 'random',
      },
    })
    renderMix()

    expect((await screen.findAllByText('Sade')).length).toBeGreaterThan(0)
    expect(screen.getByRole('button', { name: /Show settings/ })).toBeVisible()
    expect(usePlaylistRunStore.getState().run?.status.phase).toBe('active')
    expect(usePlaylistRunStore.getState().run?.spec.request).toMatchObject({
      name: 'Earlier',
    })
  })

  it('keeps the empty-selection error when every saved genre is gone', async () => {
    const { calls } = stubApi({
      'GET /api/genres': () => jsonResponse({ genres: [{ id: 'jazz', name: 'Jazz' }] }),
      'GET /api/playlists/playlist-1': () =>
        jsonResponse(
          detail({
            version: 2,
            kind: 'genre_mix',
            tracksPerSeed: 12,
            seeds: [{ id: 'gone', name: 'Shoegaze' }],
            filters: {
              region: null,
              femaleVocals: false,
              releaseRange: null,
              excludeLive: false,
            },
            popularity: 'balanced',
            orderMode: 'random',
            exclusions: { artists: [], tracks: [] },
            targetDurationMinutes: null,
          }),
        ),
    })
    renderMix()

    expect(await screen.findByRole('button', { name: 'Remove Shoegaze' })).toBeVisible()
    expect(screen.getByText('No longer available')).toBeVisible()
    expect(screen.getByRole('button', { name: 'Generate preview' })).toBeDisabled()
    expect(screen.getByText('Add at least one genre to continue.')).toBeVisible()
    expect(calls.filter((call) => call.method === 'POST')).toHaveLength(0)
    expect(calls.some((call) => call.url.includes('/api/catalog/artwork'))).toBe(false)
    expect(calls.some((call) => call.url.includes('/api/artists'))).toBe(false)
    expect(calls.some((call) => call.url.includes('/api/tracks'))).toBe(false)
  })

  it('sends empty constraints for a new manual mix', async () => {
    setAuthState(null)
    const { calls } = stubApi({
      'GET /api/genres': () => jsonResponse({ genres: [{ id: 'jazz', name: 'Jazz' }] }),
      'POST /api/generate/mix': () =>
        ndjsonResponse({ type: 'result', playlist: guestJazzPlaylist }),
    })
    const user = userEvent.setup()
    renderWithProviders(<MixPlaylistForm />)

    await user.click(screen.getByRole('radio', { name: 'Genres' }))
    await user.click(await screen.findByRole('button', { name: /Jazz/ }))
    await user.click(screen.getByRole('button', { name: 'Generate playlist' }))

    expect(calls.find((call) => call.method === 'POST')?.body).toMatchObject({
      kind: 'genre_mix',
      genreIds: ['jazz'],
      exclusions: { artists: [], tracks: [] },
      targetDurationMinutes: null,
    })
  })
})

function RecipeSurfaces() {
  const location = useLocation()
  if (location.pathname.startsWith('/create/discover')) {
    return <DiscoverPlaylistForm />
  }
  return <MixPlaylistForm />
}
