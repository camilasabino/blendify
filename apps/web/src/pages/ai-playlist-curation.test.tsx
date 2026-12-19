import { screen, waitFor } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import type { AiSessionDestinationDto, TrackOccurrence } from '@melofuse/contracts'
import { resultFingerprint } from '@/components/playlist/track-curation'
import {
  jsonResponse,
  renderWithProviders,
  setAuthState,
  stubApi,
  testUser,
  type FetchCall,
} from '@/test/app-harness'
import {
  AI_ACCESS_KEY,
  AI_PROMPT,
  AI_REFINEMENT_ID,
  AI_SESSION_ID,
  aiGeneration,
  aiTracks,
  appliedCandidateState,
  candidateReadyRefinement,
  generatedAiSessionState,
  pendingAiSessionState,
} from '@/test/ai-session-fixtures'
import { AiPlaylistPage } from './ai-playlist-page'

vi.mock('@/lib/playlist-cover', () => ({
  renderPlaylistCoverBase64: vi.fn().mockResolvedValue('cover-data'),
}))

const STORAGE_KEY = 'melofuse.aiSession'
const SESSION_ROUTE = `GET /api/ai/sessions/${AI_SESSION_ID}`
const PUBLISH_ROUTE = `POST /api/ai/sessions/${AI_SESSION_ID}/publish`
const TRANSFER_ROUTE = `POST /api/ai/sessions/${AI_SESSION_ID}/transfer`
const REFINE_ROUTE = `POST /api/ai/sessions/${AI_SESSION_ID}/refinements`
const APPLY_ROUTE = `POST /api/ai/sessions/${AI_SESSION_ID}/refinements/${AI_REFINEMENT_ID}/apply`
const SUGGESTED_TITLE = 'Melofuse · Mix · Radiohead + Interpol'
const SOUNDIIZ_URL = 'https://soundiiz.com/go/import-playlist/abcdefghijklmnop'

const fourSongs = aiGeneration({ tracks: aiTracks(4) })

function stateWith(destination: AiSessionDestinationDto | null) {
  return generatedAiSessionState(fourSongs, destination)
}

function preparedFor(positions: number[]): AiSessionDestinationDto {
  return {
    status: 'transfer_prepared',
    transfer: {
      url: SOUNDIIZ_URL,
      expiresAt: '2099-01-01T00:00:00.000Z',
      trackCount: positions.length,
    },
    positions,
  }
}

function storeSession(removedPositions: number[] = [], curatedResult: string | null = null) {
  sessionStorage.setItem(
    STORAGE_KEY,
    JSON.stringify({
      sessionId: AI_SESSION_ID,
      accessKey: AI_ACCESS_KEY,
      prompt: AI_PROMPT,
      playlistTitle: null,
      removedPositions,
      curatedResult,
    }),
  )
}

async function renderGenerated(routes: Parameters<typeof stubApi>[0]) {
  const api = stubApi(routes)
  const view = renderWithProviders(<AiPlaylistPage />, { route: '/create/ai' })
  await screen.findByRole('heading', { name: SUGGESTED_TITLE })
  return { ...api, view }
}

function removeButton(track: string) {
  return screen.getByRole('button', { name: new RegExp(`^Remove ${track} by`) })
}

function posts(calls: FetchCall[], url: string) {
  return calls.filter((call) => call.method === 'POST' && call.url.split('?')[0] === url)
}

beforeEach(() => {
  sessionStorage.clear()
  setAuthState(null)
})

afterEach(() => {
  sessionStorage.clear()
  vi.unstubAllGlobals()
  vi.restoreAllMocks()
})

describe('Create with AI preview curation', () => {
  it('saves exactly the kept songs to Spotify', async () => {
    setAuthState(testUser)
    storeSession()
    const user = userEvent.setup()
    const { calls } = await renderGenerated({
      [SESSION_ROUTE]: () => jsonResponse(stateWith(null)),
      [PUBLISH_ROUTE]: () =>
        jsonResponse(
          stateWith({
            status: 'published',
            spotifyUrl: 'https://open.spotify.com/playlist/p1',
            savedToLibrary: true,
            spotifyId: 'p1',
            coverUploadFailed: false,
            positions: [1, 3, 4],
          }),
        ),
    })

    await user.click(screen.getByRole('button', { name: 'Edit songs' }))
    await user.click(removeButton('Song 2'))
    expect(screen.getByText('3 songs · 9 min')).toBeVisible()
    expect(screen.queryByText('Song 2')).toBeNull()

    await user.click(screen.getByRole('button', { name: 'Save to Spotify' }))
    await screen.findByRole('heading', { name: 'Saved to Spotify' })

    expect(posts(calls, `/api/ai/sessions/${AI_SESSION_ID}/publish`)[0].body).toMatchObject({
      trackSelection: [
        { position: 1, trackId: 'track-1' },
        { position: 3, trackId: 'track-3' },
        { position: 4, trackId: 'track-4' },
      ],
    })
    expect(screen.queryByText('Song 2')).toBeNull()
    expect(screen.queryByRole('button', { name: 'Edit songs' })).toBeNull()
  })

  it('shows the songs of a publication made from another tab with another selection', async () => {
    setAuthState(testUser)
    storeSession()
    const user = userEvent.setup()
    await renderGenerated({
      [SESSION_ROUTE]: () => jsonResponse(stateWith(null)),
      [PUBLISH_ROUTE]: () =>
        jsonResponse(
          stateWith({
            status: 'published',
            spotifyUrl: 'https://open.spotify.com/playlist/p1',
            savedToLibrary: true,
            spotifyId: 'p1',
            coverUploadFailed: false,
            positions: [2],
          }),
        ),
    })

    await user.click(screen.getByRole('button', { name: 'Edit songs' }))
    await user.click(removeButton('Song 2'))
    await user.click(screen.getByRole('button', { name: 'Save to Spotify' }))
    await screen.findByRole('heading', { name: 'Saved to Spotify' })

    expect(
      screen.getByText(/already been sent to Spotify with a different selection/),
    ).toBeVisible()
    expect(screen.getByText('1 song · 3 min')).toBeVisible()
    expect(screen.getByText('Song 2')).toBeVisible()
    expect(screen.queryByText('Song 1')).toBeNull()
  })

  it('keeps the selection locked while the outcome of a publication is unknown', async () => {
    setAuthState(testUser)
    storeSession()
    const user = userEvent.setup()
    let sessionReads = 0
    await renderGenerated({
      [SESSION_ROUTE]: () => {
        sessionReads += 1
        return sessionReads === 1
          ? jsonResponse(stateWith(null))
          : jsonResponse(
              { statusCode: 404, code: 'AI_SESSION_NOT_FOUND', message: 'gone' },
              404,
            )
      },
      [PUBLISH_ROUTE]: () =>
        jsonResponse({ statusCode: 500, code: 'INTERNAL_ERROR', message: 'lost' }, 500),
    })
    await user.click(screen.getByRole('button', { name: 'Edit songs' }))
    await user.click(removeButton('Song 2'))

    await user.click(screen.getByRole('button', { name: 'Save to Spotify' }))
    await screen.findByRole('alert', {}, { timeout: 4_000 })

    expect(sessionReads).toBeGreaterThan(1)
    expect(screen.queryByRole('button', { name: /^Remove Song/ })).toBeNull()
    expect(screen.queryByRole('button', { name: /^Undo removing/ })).toBeNull()
    expect(screen.queryByRole('button', { name: 'Restore all' })).toBeNull()
    expect(screen.queryByText('Song 2')).toBeNull()
  }, 10_000)

  it('prepares a Soundiiz transfer for the kept songs and hides it once the selection changes', async () => {
    storeSession()
    const user = userEvent.setup()
    const { calls } = await renderGenerated({
      [SESSION_ROUTE]: () => jsonResponse(stateWith(null)),
      [TRANSFER_ROUTE]: (call) => {
        const selection = (call.body as { trackSelection: TrackOccurrence[] }).trackSelection
        return jsonResponse(stateWith(preparedFor(selection.map(({ position }) => position))))
      },
    })

    await user.click(screen.getByRole('button', { name: 'Edit songs' }))
    await user.click(removeButton('Song 2'))
    await user.click(screen.getByRole('button', { name: 'Prepare transfer' }))
    await screen.findByRole('link', { name: /Continue on Soundiiz/ })
    expect(posts(calls, `/api/ai/sessions/${AI_SESSION_ID}/transfer`)[0].body).toMatchObject({
      trackSelection: [
        { position: 1, trackId: 'track-1' },
        { position: 3, trackId: 'track-3' },
        { position: 4, trackId: 'track-4' },
      ],
    })

    await user.click(screen.getByRole('button', { name: 'Undo removing Song 2' }))

    expect(screen.queryByRole('link', { name: /Continue on Soundiiz/ })).toBeNull()
    expect(screen.getByRole('button', { name: 'Prepare transfer' })).toBeVisible()
  })

  it('never presents a stored transfer prepared for another selection', async () => {
    storeSession([2], resultFingerprint(aiTracks(4)))
    await renderGenerated({
      [SESSION_ROUTE]: () => jsonResponse(stateWith(preparedFor([1, 2, 3, 4]))),
    })

    expect(screen.queryByText('Song 2')).toBeNull()
    expect(screen.queryByRole('link', { name: /Continue on Soundiiz/ })).toBeNull()
    expect(screen.getByRole('button', { name: 'Prepare transfer' })).toBeVisible()
  })

  it('keeps removals across a reload without storing track details', async () => {
    storeSession()
    const user = userEvent.setup()
    const { view } = await renderGenerated({
      [SESSION_ROUTE]: () => jsonResponse(stateWith(null)),
    })
    await user.click(screen.getByRole('button', { name: 'Edit songs' }))
    await user.click(removeButton('Song 3'))
    view.unmount()

    const stored = sessionStorage.getItem(STORAGE_KEY) ?? ''
    expect(JSON.parse(stored)).toMatchObject({
      removedPositions: [3],
      curatedResult: resultFingerprint(aiTracks(4)),
    })
    expect(stored).not.toContain('Song 3')
    expect(stored).not.toContain('track-3')

    renderWithProviders(<AiPlaylistPage />, { route: '/create/ai' })
    await screen.findByRole('heading', { name: SUGGESTED_TITLE })
    expect(screen.queryByText('Song 3')).toBeNull()
    expect(screen.getByText('3 songs · 9 min')).toBeVisible()
  })

  it('ignores stored removals that belong to another version of the playlist', async () => {
    storeSession([2], resultFingerprint(aiTracks(3)))
    await renderGenerated({
      [SESSION_ROUTE]: () => jsonResponse(stateWith(null)),
    })

    expect(screen.getByText('Song 2')).toBeVisible()
    expect(screen.getByText('4 songs · 12 min')).toBeVisible()
  })

  it('keeps the original positions when choosing songs to keep in a refinement', async () => {
    storeSession()
    const user = userEvent.setup()
    const { calls } = await renderGenerated({
      [SESSION_ROUTE]: () => jsonResponse(stateWith(null)),
      [REFINE_ROUTE]: () =>
        jsonResponse({
          sessionId: AI_SESSION_ID,
          expiresAt: '2099-01-01T00:00:00.000Z',
          refinement: { id: AI_REFINEMENT_ID, status: 'unchanged' },
        }),
    })
    await user.click(screen.getByRole('button', { name: 'Edit songs' }))
    await user.click(removeButton('Song 1'))

    await user.click(screen.getByRole('button', { name: 'Fine-tune' }))
    expect(screen.queryByRole('button', { name: 'Done editing' })).toBeNull()
    expect(screen.queryByRole('button', { name: /^Remove Song/ })).toBeNull()
    await user.type(
      screen.getByRole('textbox', { name: 'What would you like to change?' }),
      'make it less mainstream',
    )
    await user.click(screen.getByRole('checkbox', { name: 'Keep “Song 2” in place' }))
    await user.click(screen.getByRole('button', { name: 'Preview changes' }))

    await waitFor(() =>
      expect(posts(calls, `/api/ai/sessions/${AI_SESSION_ID}/refinements`)).toHaveLength(1),
    )
    expect(posts(calls, `/api/ai/sessions/${AI_SESSION_ID}/refinements`)[0].body).toEqual({
      refinement: 'make it less mainstream',
      preservePositions: { add: [2], remove: [] },
    })
  })

  it('tells the listener which removed songs a proposal brings back and keeps them removed after applying', async () => {
    storeSession([5, 20], resultFingerprint(aiTracks(20)))
    const user = userEvent.setup()
    await renderGenerated({
      [SESSION_ROUTE]: () =>
        jsonResponse(pendingAiSessionState(candidateReadyRefinement())),
      [APPLY_ROUTE]: () => jsonResponse(appliedCandidateState()),
    })

    expect(
      screen.getByText('1 song you removed is in this version. It stays removed.'),
    ).toBeVisible()
    expect(screen.queryByRole('button', { name: 'Edit songs' })).toBeNull()

    await user.click(screen.getByRole('button', { name: 'Apply changes' }))

    await screen.findByText('19 songs · 57 min')
    expect(screen.queryByText('Song 5')).toBeNull()
    const applied = candidateReadyRefinement().candidate.playlist.tracks
    expect(JSON.parse(sessionStorage.getItem(STORAGE_KEY) ?? '{}')).toMatchObject({
      removedPositions: [5],
      curatedResult: resultFingerprint(applied),
    })
  })
})
