import { act, fireEvent, screen, waitFor, within } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import type { AiSessionDestinationDto } from '@melofuse/contracts'
import {
  jsonResponse,
  renderWithProviders,
  setAuthState,
  stubApi,
  testUser,
  type FetchCall,
} from '@/test/app-harness'
import {
  AI_SESSION_ID,
  aiGeneration,
  aiIntent,
  aiTracks,
  candidateReadyRefinement,
  generatedAiSessionState,
  pendingAiSessionState,
  storeAiSession,
} from '@/test/ai-session-fixtures'
import { api } from '@/lib/api'
import { AiPlaylistPage } from './ai-playlist-page'

const WHOLE_SELECTION = aiTracks(20).map((track, index) => ({
  position: index + 1,
  trackId: track.id,
}))

const libraryPreference = vi.hoisted(() => ({ persist: true }))

vi.mock('@/lib/persist-to-library-preference', () => ({
  readPersistToLibraryPreference: () => libraryPreference.persist,
  writePersistToLibraryPreference: vi.fn(),
}))

const SESSION_ROUTE = `GET /api/ai/sessions/${AI_SESSION_ID}`
const PUBLISH_ROUTE = `POST /api/ai/sessions/${AI_SESSION_ID}/publish`
const TRANSFER_ROUTE = `POST /api/ai/sessions/${AI_SESSION_ID}/transfer`
const SUGGESTED_TITLE = 'Melofuse · Mix · Radiohead + Interpol'
const SPOTIFY_URL = 'https://open.spotify.com/playlist/p1'
const SOUNDIIZ_URL = 'https://soundiiz.com/go/import-playlist/abcdefghijklmnop'

function stateWith(
  destination: AiSessionDestinationDto | null,
  transferAvailable = true,
) {
  return generatedAiSessionState(
    aiGeneration({ transferAvailable }),
    destination,
  )
}

function publishedAs(name: string, destination: AiSessionDestinationDto) {
  const state = stateWith(destination)
  if (state.execution?.status !== 'generated') {
    return state
  }
  const playlist = { ...state.execution.playlist, name }
  return { ...state, execution: { ...state.execution, playlist } }
}

function apiError(status: number, code: string, details?: object) {
  return jsonResponse(
    { statusCode: status, code, message: 'provider detail', details },
    status,
  )
}

function destinationCalls(calls: FetchCall[]) {
  return calls.filter((call) => /\/(publish|transfer)$/.test(call.url))
}

async function renderGenerated(
  routes: Parameters<typeof stubApi>[0],
  options: { title?: string | null; state?: ReturnType<typeof stateWith> } = {},
) {
  storeAiSession(undefined, options.title ?? null)
  const api = stubApi({
    [SESSION_ROUTE]: () => jsonResponse(options.state ?? stateWith(null)),
    ...routes,
  })
  const view = renderWithProviders(<AiPlaylistPage />, { route: '/create/ai' })
  await screen.findByRole('heading', {
    name: options.title ?? SUGGESTED_TITLE,
  })
  return { ...api, queryClient: view.queryClient }
}

function publishButton() {
  return screen.getByRole('button', { name: 'Save to Spotify' })
}

beforeEach(() => {
  sessionStorage.clear()
  libraryPreference.persist = true
  setAuthState(null)
})

afterEach(() => {
  sessionStorage.clear()
  vi.unstubAllGlobals()
  vi.restoreAllMocks()
})

describe('Create with AI preview expiry', () => {
  function expiringIn(
    minutes: number,
    destination: AiSessionDestinationDto | null = null,
  ) {
    return {
      ...stateWith(destination),
      expiresAt: new Date(Date.now() + minutes * 60_000 - 5_000).toISOString(),
    }
  }

  it.each([
    ['Guest', null],
    ['Spotify', testUser],
  ])('counts down to the session expiry in %s Mode', async (_, user) => {
    setAuthState(user)

    await renderGenerated({}, { state: expiringIn(9) })

    expect(screen.getByText('Expires in 9 min')).toBeVisible()
  })

  it('keeps the generated playlist on screen once the session time ran out', async () => {
    await renderGenerated({}, { state: expiringIn(-1) })

    expect(
      screen.getAllByText(
        'This Fuselist has expired. Create a new one to continue.',
      ),
    ).not.toHaveLength(0)
    expect(screen.getByRole('heading', { name: SUGGESTED_TITLE })).toBeVisible()
  })

  function runOutSessionTime() {
    const later = Date.now() + 60 * 60_000
    vi.spyOn(Date, 'now').mockReturnValue(later)
    act(() => {
      window.dispatchEvent(new Event('focus'))
    })
  }

  it('disables saving, refining and renaming at expiry, keeping the player', async () => {
    setAuthState(testUser)
    const { calls } = await renderGenerated({}, { state: expiringIn(9) })
    const player = screen.getByRole('tab', { name: 'Listen here' })
    expect(publishButton()).toBeEnabled()

    runOutSessionTime()

    expect(
      screen.getByText(
        'You can keep listening, but it can no longer be saved or fine-tuned.',
      ),
    ).toBeVisible()
    expect(publishButton()).toBeDisabled()
    expect(publishButton()).toHaveAccessibleDescription(
      /can no longer be saved or fine-tuned/,
    )
    expect(
      screen.getByRole('button', { name: 'Fine-tune' }),
    ).toBeDisabled()
    expect(screen.queryByRole('button', { name: 'Edit title' })).toBeNull()
    expect(screen.getByRole('button', { name: 'Create another' })).toBeEnabled()
    expect(screen.getByRole('button', { name: 'Edit request' })).toBeEnabled()
    expect(screen.getByRole('tab', { name: 'Listen here' })).toBe(player)
    expect(destinationCalls(calls)).toHaveLength(0)
  })

  it('disables the Soundiiz transfer at expiry', async () => {
    await renderGenerated({}, { state: expiringIn(9) })

    runOutSessionTime()

    expect(
      screen.getByText('It can no longer be fine-tuned or transferred.'),
    ).toBeVisible()
    expect(
      screen.getByRole('button', { name: 'Prepare transfer' }),
    ).toBeDisabled()
    expect(
      screen.getByRole('button', { name: 'Fine-tune' }),
    ).toBeDisabled()
  })

  it('does not mention the transfer at expiry when Soundiiz is disabled', async () => {
    await renderGenerated(
      {},
      { state: { ...stateWith(null, false), expiresAt: expiringIn(9).expiresAt } },
    )

    runOutSessionTime()

    expect(screen.getByText('It can no longer be fine-tuned.')).toBeVisible()
    expect(document.body.textContent).not.toMatch(/transferred|Soundiiz/)
    expect(
      screen.getByRole('button', { name: 'Fine-tune' }),
    ).toBeDisabled()
  })

  it('disables a pending transfer retry at expiry', async () => {
    const user = userEvent.setup()
    await renderGenerated(
      {
        [TRANSFER_ROUTE]: () => apiError(503, 'TRANSFER_PROVIDER_UNAVAILABLE'),
      },
      { state: expiringIn(9) },
    )
    await user.click(screen.getByRole('button', { name: 'Prepare transfer' }))
    expect(await screen.findByRole('button', { name: 'Try again' })).toBeEnabled()

    runOutSessionTime()

    expect(screen.getByRole('button', { name: 'Try again' })).toBeDisabled()
  })

  it('does not offer to reconnect Spotify for a preview that expired', async () => {
    const user = userEvent.setup()
    setAuthState(testUser)
    await renderGenerated(
      { [PUBLISH_ROUTE]: () => apiError(401, 'SPOTIFY_REAUTH_REQUIRED') },
      { state: expiringIn(9) },
    )
    await user.click(publishButton())
    await screen.findByRole('button', { name: 'Connect Spotify' })

    runOutSessionTime()

    expect(screen.queryByRole('button', { name: 'Connect Spotify' })).toBeNull()
    expect(screen.queryByRole('alert')).toBeNull()
    expect(publishButton()).toBeDisabled()
  })

  it('blocks an open refinement request at expiry but lets the user cancel it', async () => {
    const user = userEvent.setup()
    const { calls } = await renderGenerated({}, { state: expiringIn(9) })
    await user.click(screen.getByRole('button', { name: 'Fine-tune' }))
    const field = screen.getByRole('textbox')
    fireEvent.change(field, { target: { value: 'less mainstream' } })

    runOutSessionTime()

    expect(screen.getByRole('button', { name: 'Preview changes' })).toBeDisabled()
    fireEvent.keyDown(field, { key: 'Enter', metaKey: true })
    expect(calls.filter((call) => call.url.includes('/refinements'))).toHaveLength(0)
    expect(screen.getByRole('button', { name: 'Cancel' })).toBeEnabled()
  })

  it('disables applying or discarding a pending version at expiry', async () => {
    await renderGenerated(
      {},
      {
        state: {
          ...pendingAiSessionState(candidateReadyRefinement()),
          expiresAt: expiringIn(9).expiresAt,
        },
      },
    )

    runOutSessionTime()

    expect(screen.getByRole('button', { name: 'Apply changes' })).toBeDisabled()
    expect(screen.getByRole('button', { name: 'Cancel' })).toBeDisabled()
  })

  it.each<[string, AiSessionDestinationDto]>([
    [
      'published',
      {
        status: 'published',
        spotifyUrl: SPOTIFY_URL,
        savedToLibrary: true,
        spotifyId: 'playlist-1',
        coverUploadFailed: false,
      },
    ],
    [
      'transfer_prepared',
      {
        status: 'transfer_prepared',
        transfer: {
          url: SOUNDIIZ_URL,
          expiresAt: '2099-01-01T00:00:00.000Z',
          trackCount: 20,
        },
        positions: Array.from({ length: 20 }, (_, index) => index + 1),
      },
    ],
  ])('hides the session countdown once the result is %s', async (_, destination) => {
    await renderGenerated({}, { state: expiringIn(9, destination) })

    expect(screen.queryByText(/^Expires in/)).toBeNull()
  })
})

describe('Create with AI Guest destination', () => {
  it('prepares a Soundiiz transfer only on click, with the edited title', async () => {
    const user = userEvent.setup()
    let resolveTransfer: (response: Response) => void = () => undefined
    const { calls } = await renderGenerated(
      {
        [TRANSFER_ROUTE]: () =>
          new Promise<Response>((resolve) => {
            resolveTransfer = resolve
          }),
      },
      { title: 'Rainy run' },
    )

    expect(destinationCalls(calls)).toHaveLength(0)
    expect(screen.queryByRole('button', { name: 'Save to Spotify' })).toBeNull()
    const prepare = screen.getByRole('button', { name: 'Prepare transfer' })
    await user.click(prepare)
    await user.click(prepare)
    expect(
      screen.getByRole('button', { name: 'Preparing transfer…' }),
    ).toBeDisabled()

    resolveTransfer(
      jsonResponse(
        stateWith({
          status: 'transfer_prepared',
          transfer: {
            url: SOUNDIIZ_URL,
            expiresAt: '2099-01-01T00:00:00.000Z',
            trackCount: 20,
          },
          positions: Array.from({ length: 20 }, (_, index) => index + 1),
        }),
      ),
    )

    const link = await screen.findByRole('link', {
      name: 'Continue on Soundiiz (opens in a new tab)',
    })
    expect(link).toHaveAttribute('href', SOUNDIIZ_URL)
    expect(link).toHaveAttribute('rel', 'noopener noreferrer')
    await waitFor(() => expect(link).toHaveFocus())
    expect(destinationCalls(calls)).toEqual([
      {
        url: `/api/ai/sessions/${AI_SESSION_ID}/transfer`,
        method: 'POST',
        body: { name: 'Rainy run', trackSelection: WHOLE_SELECTION },
      },
    ])
    expect(screen.getByText(/Transfer prepared for 20 songs/)).toBeVisible()
    expect(screen.queryByRole('button', { name: 'Edit title' })).toBeNull()
    expect(
      screen.getByText('This Fuselist isn’t saved to Spotify.'),
    ).toBeVisible()
  })

  it('restores a prepared transfer without preparing another one', async () => {
    const { calls } = await renderGenerated(
      {},
      {
        state: stateWith({
          status: 'transfer_prepared',
          transfer: {
            url: SOUNDIIZ_URL,
            expiresAt: '2099-01-01T00:00:00.000Z',
            trackCount: 20,
          },
          positions: Array.from({ length: 20 }, (_, index) => index + 1),
        }),
      },
    )

    expect(
      await screen.findByRole('link', {
        name: 'Continue on Soundiiz (opens in a new tab)',
      }),
    ).not.toHaveFocus()
    expect(
      screen.queryByRole('button', { name: 'Prepare transfer' }),
    ).toBeNull()
    expect(destinationCalls(calls)).toHaveLength(0)
  })

  it('shows no transfer action when Guest transfer is unavailable', async () => {
    await renderGenerated({}, { state: stateWith(null, false) })

    expect(
      screen.queryByRole('button', { name: 'Prepare transfer' }),
    ).toBeNull()
    expect(screen.queryByRole('button', { name: 'Save to Spotify' })).toBeNull()
  })

  it('keeps Soundiiz errors typed and retryable', async () => {
    const user = userEvent.setup()
    await renderGenerated({
      [TRANSFER_ROUTE]: () =>
        apiError(503, 'TRANSFER_PROVIDER_UNAVAILABLE', {
          retryAfterSeconds: 30,
        }),
    })

    await user.click(screen.getByRole('button', { name: 'Prepare transfer' }))

    const message = await screen.findByText(
      /Soundiiz isn’t responding right now\. Try again in/,
    )
    expect(message).toHaveAttribute('role', 'alert')
    expect(screen.getByRole('button', { name: 'Try again' })).toBeEnabled()
    expect(document.body.textContent).not.toContain('provider detail')
  })
})

describe('Create with AI Spotify destination', () => {
  beforeEach(() => setAuthState(testUser))

  it('saves the server-held preview to Spotify with the edited title only after the click', async () => {
    const user = userEvent.setup()
    let resolvePublish: (response: Response) => void = () => undefined
    const { calls, queryClient } = await renderGenerated(
      {
        [PUBLISH_ROUTE]: () =>
          new Promise<Response>((resolve) => {
            resolvePublish = resolve
          }),
      },
      { title: 'Late night edit' },
    )
    const invalidate = vi.spyOn(queryClient, 'invalidateQueries')

    expect(destinationCalls(calls)).toHaveLength(0)
    expect(
      screen.queryByRole('button', { name: 'Prepare transfer' }),
    ).toBeNull()
    expect(
      screen.getByText(
        'It’ll be a private playlist with this title on Spotify, and a Melofusion in your Library.',
      ),
    ).toBeVisible()
    await user.click(publishButton())
    const busy = await screen.findByRole('button', {
      name: 'Saving to Spotify…',
    })
    expect(busy).toBeDisabled()
    await user.click(busy)
    expect(screen.queryByRole('button', { name: 'Edit title' })).toBeNull()

    resolvePublish(
      jsonResponse(
        publishedAs('Late night edit', {
          status: 'published',
          spotifyUrl: SPOTIFY_URL,
          savedToLibrary: true,
          spotifyId: 'playlist-1',
          coverUploadFailed: false,
        }),
      ),
    )

    const saved = await screen.findByRole('heading', {
      name: 'Saved to Spotify',
    })
    await waitFor(() => expect(saved).toHaveFocus())
    expect(
      screen.getByText(
        'It’s a playlist in your Spotify account now, and a Melofusion in your Library.',
      ),
    ).toBeVisible()
    const open = screen.getByRole('link', {
      name: 'Open in Spotify (opens in a new tab)',
    })
    expect(open).toHaveAttribute('href', SPOTIFY_URL)
    expect(open).toHaveAttribute('rel', 'noopener noreferrer')
    expect(screen.queryByRole('button', { name: 'Save to Spotify' })).toBeNull()
    expect(
      screen.queryByText('This Fuselist isn’t saved to Spotify.'),
    ).toBeNull()
    expect(
      screen.getByRole('heading', { name: 'Late night edit' }),
    ).toBeVisible()

    const publishCalls = destinationCalls(calls)
    expect(publishCalls).toHaveLength(1)
    expect(publishCalls[0].body).toEqual({
      name: 'Late night edit',
      persistToLibrary: true,
      trackSelection: WHOLE_SELECTION,
    })
    expect(invalidate).toHaveBeenCalledWith({ queryKey: ['playlists'] })
  })

  it('follows the Library preference and falls back to the suggested title', async () => {
    libraryPreference.persist = false
    const user = userEvent.setup()
    const { calls, queryClient } = await renderGenerated({
      [PUBLISH_ROUTE]: () =>
        jsonResponse(
          stateWith({
            status: 'published',
            spotifyUrl: SPOTIFY_URL,
            savedToLibrary: false,
            spotifyId: 'playlist-1',
            coverUploadFailed: false,
          }),
        ),
    })
    const invalidate = vi.spyOn(queryClient, 'invalidateQueries')

    expect(
      screen.getByText(
        'It’ll be a private playlist with this title in your Spotify account.',
      ),
    ).toBeVisible()
    await user.click(publishButton())

    expect(
      await screen.findByText('It’s a playlist in your Spotify account now. Enjoy the listen.'),
    ).toBeVisible()
    expect(destinationCalls(calls)[0].body).toEqual({
      name: SUGGESTED_TITLE,
      persistToLibrary: false,
      trackSelection: WHOLE_SELECTION,
    })
    expect(invalidate).not.toHaveBeenCalledWith({ queryKey: ['playlists'] })
  })

  it.each([
    ['revoked Spotify authorization', 'SPOTIFY_REAUTH_REQUIRED'],
    ['expired Melofuse session', 'UNAUTHORIZED'],
  ])(
    'offers to reconnect Spotify instead of retrying after a %s, keeping the preview',
    async (_label, code) => {
      const user = userEvent.setup()
      const loginUrl = vi.spyOn(api, 'loginUrl').mockReturnValue('#reconnect')
      const { calls } = await renderGenerated({
        [PUBLISH_ROUTE]: () => apiError(401, code),
      })

      await user.click(publishButton())

      expect(await screen.findByRole('alert')).toHaveTextContent(
        'Spotify needs you to connect again before saving this playlist. The selection stays here.',
      )
      expect(
        screen.queryByRole('button', { name: 'Save to Spotify' }),
      ).not.toBeInTheDocument()
      expect(
        screen.getByRole('heading', { name: SUGGESTED_TITLE }),
      ).toBeVisible()
      expect(screen.getByRole('tab', { name: 'Listen here' })).toBeVisible()
      const reconnect = screen.getByRole('button', { name: 'Connect Spotify' })
      await waitFor(() => expect(reconnect).toHaveFocus())

      await user.keyboard('{Enter}')

      expect(loginUrl).toHaveBeenCalledTimes(1)
      expect(sessionStorage.getItem('melofuse.appReturnTo')).toContain(
        '/create/ai',
      )
      expect(sessionStorage.getItem('melofuse.aiSession')).not.toBeNull()
      expect(destinationCalls(calls)).toHaveLength(1)
    },
  )

  it('reloads the session when the playlist was already sent from another tab', async () => {
    const user = userEvent.setup()
    const states = [
      stateWith(null),
      stateWith({
        status: 'published',
        spotifyUrl: SPOTIFY_URL,
        savedToLibrary: true,
        spotifyId: 'playlist-1',
        coverUploadFailed: false,
      }),
    ]
    const { calls } = await renderGenerated({
      [SESSION_ROUTE]: () =>
        jsonResponse(states.length > 1 ? states.shift() : states[0]),
      [PUBLISH_ROUTE]: () => apiError(409, 'AI_DESTINATION_UNAVAILABLE'),
    })

    await user.click(publishButton())

    expect(
      await screen.findByRole('heading', { name: 'Saved to Spotify' }),
    ).toBeVisible()
    expect(screen.queryByRole('button', { name: 'Save to Spotify' })).toBeNull()
    expect(destinationCalls(calls)).toHaveLength(1)
  })

  it('keeps Retry for a temporary Spotify failure instead of asking to reconnect', async () => {
    const user = userEvent.setup()
    const { calls } = await renderGenerated({
      [PUBLISH_ROUTE]: () => apiError(500, 'INTERNAL_ERROR'),
    })

    await user.click(publishButton())

    expect(
      await screen.findByRole('alert', {}, { timeout: 6_000 }),
    ).toHaveTextContent('We couldn’t save the playlist to Spotify. Try again.')
    expect(publishButton()).toBeEnabled()
    expect(
      screen.queryByRole('button', { name: 'Connect Spotify' }),
    ).not.toBeInTheDocument()
    expect(destinationCalls(calls)).toHaveLength(1)
  }, 15_000)

  it('shows the typed Spotify limit and lets the user try again', async () => {
    const user = userEvent.setup()
    await renderGenerated({
      [PUBLISH_ROUTE]: () =>
        apiError(429, 'SPOTIFY_RATE_LIMITED', {
          retryAfterSeconds: 45,
          retryAfterSource: 'spotify',
        }),
    })

    await user.click(publishButton())

    const message = await screen.findByText(
      'Spotify is temporarily limiting requests from Melofuse and asked to wait about 45 seconds before trying again.',
    )
    expect(message).toHaveAttribute('role', 'alert')
    expect(
      screen.getByRole('button', { name: 'Why am I seeing this?' }),
    ).toHaveAttribute('aria-expanded', 'false')
    expect(document.body.textContent).not.toMatch(
      /SPOTIFY_RATE_LIMITED|provider detail/,
    )
    expect(publishButton()).toBeEnabled()
    expect(
      screen.queryByRole('button', { name: 'Connect Spotify' }),
    ).not.toBeInTheDocument()
  })

  it('returns to the composer when the session expired', async () => {
    const user = userEvent.setup()
    await renderGenerated({
      [PUBLISH_ROUTE]: () => apiError(404, 'AI_SESSION_NOT_FOUND'),
    })

    await user.click(publishButton())

    expect(
      await screen.findByRole('textbox', { name: 'Playlist request' }),
    ).toBeVisible()
    expect(sessionStorage.getItem('melofuse.aiSession')).toBeNull()
  })

  it('restores a published playlist without publishing again', async () => {
    const { calls } = await renderGenerated(
      {},
      {
        state: stateWith({
          status: 'published',
          spotifyUrl: SPOTIFY_URL,
          savedToLibrary: true,
          spotifyId: 'playlist-1',
          coverUploadFailed: false,
        }),
      },
    )

    expect(
      screen.getByRole('heading', { name: 'Saved to Spotify' }),
    ).not.toHaveFocus()
    expect(screen.queryByRole('button', { name: 'Save to Spotify' })).toBeNull()
    expect(destinationCalls(calls)).toHaveLength(0)
  })

  describe('object naming across the publish boundary', () => {
    function renderWithDestination(
      destination: AiSessionDestinationDto | null,
    ) {
      const generation = aiGeneration({
        intent: {
          ...aiIntent,
          mood: 'dark',
          moodNotAppliedReason: 'seed_not_mood_based',
        },
        unmetConstraints: [
          { type: 'track_count', requested: 30, actual: 20 },
          {
            type: 'duration',
            requestedMinutes: 90,
            actualDurationMs: 3_600_000,
          },
        ],
      })
      return renderGenerated(
        {},
        { state: generatedAiSessionState(generation, destination) },
      )
    }

    it('calls a playlist confirmed on Spotify a playlist', async () => {
      await renderWithDestination({
        status: 'published',
        spotifyUrl: SPOTIFY_URL,
        savedToLibrary: true,
        spotifyId: 'playlist-1',
        coverUploadFailed: false,
      })

      expect(screen.queryByText('Your Fuselist')).toBeNull()
      expect(document.body).not.toHaveTextContent(/Fuselist/)
      expect(document.body).toHaveTextContent(
        'You asked for 30 songs; this playlist has 20.',
      )
      expect(document.body).toHaveTextContent(
        /You asked for about 90 min; this playlist runs/,
      )
      expect(document.body).toHaveTextContent(
        'This playlist starts from the artists or song you named.',
      )
    })

    it.each<[string, AiSessionDestinationDto | null]>([
      ['before saving', null],
      [
        'after preparing a Soundiiz transfer',
        {
          status: 'transfer_prepared',
          transfer: {
            url: SOUNDIIZ_URL,
            expiresAt: '2099-01-01T00:00:00.000Z',
            trackCount: 20,
          },
          positions: WHOLE_SELECTION.map(({ position }) => position),
        },
      ],
      [
        'when Spotify did not confirm the save',
        {
          status: 'publish_incomplete',
          spotifyUrl: null,
          reason: 'outcome_unknown',
        },
      ],
      [
        'when the save is incomplete',
        {
          status: 'publish_incomplete',
          spotifyUrl: SPOTIFY_URL,
          reason: 'tracks_incomplete',
        },
      ],
    ])('keeps the Fuselist naming %s', async (_, destination) => {
      await renderWithDestination(destination)

      expect(screen.getByText('Your Fuselist')).toBeVisible()
      expect(document.body).toHaveTextContent(
        'You asked for 30 songs; this Fuselist has 20.',
      )
      expect(document.body).toHaveTextContent(
        /You asked for about 90 min; this Fuselist runs/,
      )
      expect(document.body).toHaveTextContent(
        'This Fuselist starts from the artists or song you named.',
      )
    })
  })

  it('explains a partial or uncertain publish without offering a retry', async () => {
    await renderGenerated(
      {},
      {
        state: stateWith({
          status: 'publish_incomplete',
          spotifyUrl: SPOTIFY_URL,
          reason: 'tracks_incomplete',
        }),
      },
    )

    const section = screen
      .getByRole('heading', { name: 'Couldn’t finish saving to Spotify' })
      .closest('section') as HTMLElement
    expect(within(section).getByRole('alert')).toHaveTextContent(
      'The playlist exists on Spotify, but some songs may be missing.',
    )
    expect(
      within(section).getByRole('link', { name: /Open in Spotify/ }),
    ).toHaveAttribute('href', SPOTIFY_URL)
    expect(
      screen.queryByRole('button', { name: /Save to Spotify|Try again/ }),
    ).toBeNull()
  })

  it('reports an uncertain publish without a Spotify link', async () => {
    await renderGenerated(
      {},
      {
        state: stateWith({
          status: 'publish_incomplete',
          spotifyUrl: null,
          reason: 'outcome_unknown',
        }),
      },
    )

    expect(screen.getByRole('alert')).toHaveTextContent(
      'Spotify didn’t confirm whether the playlist was created',
    )
    expect(screen.queryByRole('link', { name: /Open in Spotify/ })).toBeNull()
    expect(screen.queryByRole('button', { name: 'Save to Spotify' })).toBeNull()
  })
})
