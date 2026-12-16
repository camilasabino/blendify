import { screen, waitFor, within } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import type { GeneratedPlaylistDto } from '@melofuse/contracts'
import App from '@/App'
import { usePlaylistRunStore } from '@/stores/playlist-run-store'
import {
  ACCEPTED_TERMS,
  jsonResponse,
  ndjsonResponse,
  renderWithProviders,
  setAuthState,
  stubApi,
  testUser,
  type FetchCall,
} from '@/test/app-harness'
import {
  cleanAvailabilityResult,
  emptyLibraryPage,
  guestJazzPlaylist,
  jazzPreview,
  jazzPreviewPlaylist,
  jazzTracks,
  PREVIEW_ID,
  previewState,
  publishedDestination,
} from '@/test/playlist-fixtures'

vi.mock('@/lib/playlist-cover', () => ({
  renderPlaylistCoverBase64: vi.fn().mockResolvedValue('cover-data'),
}))

type User = ReturnType<typeof userEvent.setup>

const SPOTIFY_STORAGE_KEY = 'melofuse.spotifyPreview'
const GUEST_STORAGE_KEY = 'melofuse.guestResult'
const SOUNDIIZ_URL = 'https://soundiiz.com/go/import-playlist/abcdefghijklmnop'
const SAVE_ROUTE = `POST /api/previews/${PREVIEW_ID}/save`

const spotifyPlaylist = { ...jazzPreviewPlaylist, tracks: jazzTracks }

const guestPlaylist: GeneratedPlaylistDto = {
  ...guestJazzPlaylist,
  tracks: jazzTracks,
  transfer: { token: 'signed-token', expiresAt: '2099-01-01T00:00:00.000Z' },
}

const progress = {
  type: 'progress',
  phase: 'matching_tracks',
  current: 1,
  total: 1,
  percent: 90,
}

function stubSpotifyApi(overrides: Parameters<typeof stubApi>[0] = {}) {
  return stubApi({
    'GET /api/auth/me': () =>
      jsonResponse({ user: testUser, spotifyAccess: true, terms: ACCEPTED_TERMS }),
    'GET /api/genres': () => jsonResponse({ genres: [{ id: 'jazz', name: 'Jazz' }] }),
    'POST /api/previews/mix': () =>
      ndjsonResponse(progress, {
        type: 'result',
        playlist: jazzPreview({ playlist: spotifyPlaylist }),
      }),
    [`GET /api/previews/${PREVIEW_ID}`]: () =>
      jsonResponse(previewState(null, { playlist: spotifyPlaylist })),
    [SAVE_ROUTE]: () =>
      jsonResponse(previewState(publishedDestination, { playlist: spotifyPlaylist })),
    'GET /api/playlists': () => jsonResponse(emptyLibraryPage),
    'POST /api/playlists/availability': () => jsonResponse(cleanAvailabilityResult),
    'GET /api/player/devices': () => jsonResponse({ devices: [] }),
    ...overrides,
  })
}

function stubGuestApi(overrides: Parameters<typeof stubApi>[0] = {}) {
  return stubApi({
    'GET /api/auth/me': () => jsonResponse({ terms: ACCEPTED_TERMS, user: null }),
    'GET /api/genres': () => jsonResponse({ genres: [{ id: 'jazz', name: 'Jazz' }] }),
    'POST /api/generate/mix': () =>
      ndjsonResponse(progress, { type: 'result', playlist: guestPlaylist }),
    'POST /api/transfers': () =>
      jsonResponse({ url: SOUNDIIZ_URL, expiresAt: '2099-01-01T00:00:00.000Z', trackCount: 2 }),
    ...overrides,
  })
}

async function generateJazzMix(user: User, submitLabel: string) {
  await user.click(await screen.findByRole('radio', { name: 'Genres' }))
  await user.click(await screen.findByRole('button', { name: /Jazz/ }))
  await user.click(screen.getByRole('button', { name: submitLabel }))
  await screen.findByRole('heading', { name: 'Melofuse · Mix · Jazz' })
}

function reload(route = '/create/mix') {
  usePlaylistRunStore.getState().discard()
  return renderWithProviders(<App />, { route })
}

function removeButton(name: string) {
  return screen.getByRole('button', { name: new RegExp(`^Remove ${name} by`) })
}

function callsTo(calls: FetchCall[], url: string) {
  return calls.filter((call) => call.method === 'POST' && call.url === url)
}

afterEach(() => {
  vi.unstubAllGlobals()
})

describe('Preview curation in Spotify Mode', () => {
  beforeEach(() => {
    setAuthState(testUser)
  })

  it('removes songs without any request, keeping order, count and duration in step', async () => {
    const user = userEvent.setup()
    const { calls } = stubSpotifyApi()
    renderWithProviders(<App />, { route: '/create/mix' })
    await generateJazzMix(user, 'Generate preview')
    const requestsBefore = calls.length

    expect(screen.getByText('3 songs · 24 min')).toBeVisible()
    expect(screen.queryByRole('button', { name: /^Remove / })).toBeNull()

    const toggle = screen.getByRole('button', { name: 'Edit songs' })
    await user.click(toggle)
    expect(screen.getByRole('button', { name: 'Done editing' })).toHaveAttribute(
      'aria-pressed',
      'true',
    )
    await user.click(removeButton('Second Light'))

    expect(screen.queryByText('Second Light')).toBeNull()
    expect(screen.getByText('2 songs · 15 min')).toBeVisible()
    expect(screen.getByText('1 song removed')).toBeVisible()
    expect(screen.getByText('Removed Second Light. 2 songs left.')).toBeInTheDocument()
    const names = screen
      .getAllByText(/^(So What|Third Room)$/)
      .map((element) => element.textContent)
    expect(names.indexOf('So What')).toBeLessThan(names.indexOf('Third Room'))
    expect(removeButton('Third Room')).toHaveFocus()
    expect(calls).toHaveLength(requestsBefore)
  })

  it('undoes the last removal and restores the original selection', async () => {
    const user = userEvent.setup()
    stubSpotifyApi()
    renderWithProviders(<App />, { route: '/create/mix' })
    await generateJazzMix(user, 'Generate preview')

    await user.click(screen.getByRole('button', { name: 'Edit songs' }))
    await user.click(removeButton('Second Light'))
    await user.click(removeButton('Third Room'))
    expect(screen.getByText('2 songs removed')).toBeVisible()

    await user.click(screen.getByRole('button', { name: 'Undo removing Third Room' }))
    expect(screen.getByText('Third Room')).toBeVisible()
    expect(screen.queryByText('Second Light')).toBeNull()

    await user.click(screen.getByRole('button', { name: 'Restore all' }))
    expect(screen.getByText('Second Light')).toBeVisible()
    expect(screen.getByText('3 songs · 24 min')).toBeVisible()
    expect(screen.queryByText(/songs? removed/)).toBeNull()
    expect(screen.getByText('Original selection restored.')).toBeInTheDocument()
  })

  it('keeps at least one song', async () => {
    const user = userEvent.setup()
    stubSpotifyApi()
    renderWithProviders(<App />, { route: '/create/mix' })
    await generateJazzMix(user, 'Generate preview')

    await user.click(screen.getByRole('button', { name: 'Edit songs' }))
    await user.click(removeButton('Second Light'))
    await user.click(removeButton('Third Room'))

    const last = removeButton('So What')
    expect(last).toHaveAttribute('aria-disabled', 'true')
    expect(last).toHaveAccessibleDescription('A playlist needs at least one song.')
    await user.click(last)
    expect(screen.getByText('So What')).toBeVisible()
    expect(screen.getByText('1 song · 9 min')).toBeVisible()
  })

  it('keeps removals across a reload and saves exactly the kept songs', async () => {
    const user = userEvent.setup()
    const { calls } = stubSpotifyApi({
      [SAVE_ROUTE]: () =>
        jsonResponse(
          previewState(
            { ...publishedDestination, positions: [1, 3] },
            { playlist: spotifyPlaylist },
          ),
        ),
    })
    const first = renderWithProviders(<App />, { route: '/create/mix' })
    await generateJazzMix(user, 'Generate preview')
    await user.click(screen.getByRole('button', { name: 'Edit songs' }))
    await user.click(removeButton('Second Light'))

    const stored = sessionStorage.getItem(SPOTIFY_STORAGE_KEY) ?? ''
    expect(JSON.parse(stored)).toMatchObject({ removedPositions: [2] })
    expect(stored).not.toContain('Second Light')
    expect(stored).not.toContain('track-2')
    first.unmount()

    reload()
    await screen.findByRole('heading', { name: 'Melofuse · Mix · Jazz' })
    expect(screen.queryByText('Second Light')).toBeNull()
    expect(screen.getByText('2 songs · 15 min')).toBeVisible()

    await user.click(screen.getByRole('button', { name: 'Save to Spotify' }))
    await screen.findByRole('heading', { name: 'Saved to Spotify' })

    const saves = callsTo(calls, `/api/previews/${PREVIEW_ID}/save`)
    expect(saves).toHaveLength(1)
    expect(saves[0].body).toMatchObject({
      trackSelection: [
        { position: 1, trackId: 'track-1' },
        { position: 3, trackId: 'track-3' },
      ],
    })
    expect(screen.queryByText('Second Light')).toBeNull()
    expect(screen.queryByRole('button', { name: 'Edit songs' })).toBeNull()
  })

  it('locks the selection while the save is in progress', async () => {
    const user = userEvent.setup()
    let release: (response: Response) => void = () => undefined
    stubSpotifyApi({
      [SAVE_ROUTE]: () =>
        new Promise<Response>((resolve) => {
          release = resolve
        }),
    })
    renderWithProviders(<App />, { route: '/create/mix' })
    await generateJazzMix(user, 'Generate preview')
    await user.click(screen.getByRole('button', { name: 'Edit songs' }))
    await user.click(removeButton('Second Light'))

    await user.click(screen.getByRole('button', { name: 'Save to Spotify' }))
    await waitFor(() =>
      expect(screen.queryByRole('button', { name: /^Remove / })).toBeNull(),
    )
    expect(screen.queryByRole('button', { name: 'Restore all' })).toBeNull()

    release(jsonResponse(previewState(publishedDestination, { playlist: spotifyPlaylist })))
    await screen.findByRole('heading', { name: 'Saved to Spotify' })
  })
})

describe('Preview curation in Guest Mode', () => {
  beforeEach(() => {
    setAuthState(null)
  })

  it('transfers only the kept songs and asks for a new transfer after another edit', async () => {
    const user = userEvent.setup()
    const { calls } = stubGuestApi()
    renderWithProviders(<App />, { route: '/create/mix' })
    await generateJazzMix(user, 'Generate playlist')

    await user.click(screen.getByRole('button', { name: 'Edit songs' }))
    await user.click(removeButton('Second Light'))
    await user.click(screen.getByRole('button', { name: 'Prepare transfer' }))
    await screen.findByRole('link', { name: /Continue on Soundiiz/ })

    expect(callsTo(calls, '/api/transfers')).toEqual([
      expect.objectContaining({
        body: { transferToken: 'signed-token', trackPositions: [1, 3] },
      }),
    ])

    await user.click(screen.getByRole('button', { name: 'Undo removing Second Light' }))
    expect(screen.queryByRole('link', { name: /Continue on Soundiiz/ })).toBeNull()
    await user.click(screen.getByRole('button', { name: 'Prepare transfer' }))
    await screen.findByRole('link', { name: /Continue on Soundiiz/ })
    expect(callsTo(calls, '/api/transfers').at(-1)?.body).toEqual({
      transferToken: 'signed-token',
    })
  })

  it('keeps removals across a reload', async () => {
    const user = userEvent.setup()
    const { calls } = stubGuestApi()
    const first = renderWithProviders(<App />, { route: '/create/mix' })
    await generateJazzMix(user, 'Generate playlist')
    await user.click(screen.getByRole('button', { name: 'Edit songs' }))
    await user.click(removeButton('Third Room'))
    first.unmount()

    reload()
    const heading = await screen.findByRole('heading', { name: 'Melofuse · Mix · Jazz' })
    const result = heading.closest('section') as HTMLElement
    expect(within(result).queryByText('Third Room')).toBeNull()
    expect(within(result).getByText('2 songs · 19 min')).toBeVisible()
    expect(callsTo(calls, '/api/generate/mix')).toHaveLength(1)
    expect(JSON.parse(sessionStorage.getItem(GUEST_STORAGE_KEY) ?? '{}')).toMatchObject({
      removedTracks: [{ position: 3, trackId: 'track-3' }],
    })
  })
})
