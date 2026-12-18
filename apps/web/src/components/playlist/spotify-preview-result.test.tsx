import { render, screen } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { MemoryRouter } from 'react-router-dom'
import { QueryClient, QueryClientProvider } from '@tanstack/react-query'
import { useLocaleStore } from '@/i18n/use-locale'
import { ApiError } from '@/lib/api-error'
import {
  newSpotifySession,
  type SpotifySaveState,
  type SpotifySession,
} from '@/stores/playlist-run-store'
import type { TrackCuration } from '@/components/playlist/track-curation'
import {
  jazzPreview,
  jazzTracks,
  publishedDestination,
} from '@/test/playlist-fixtures'
import { SpotifyPreviewResult } from './spotify-preview-result'

function setup(
  save: SpotifySaveState,
  overrides: Partial<SpotifySession> = {},
) {
  useLocaleStore.getState().setLocale('en')
  const preview = jazzPreview()
  const actions = {
    setTitle: vi.fn(),
    setCoverOption: vi.fn(),
    save: vi.fn(),
    checkStatus: vi.fn(),
  }
  const handlers = {
    onCopy: vi.fn(),
    onGenerateAgain: vi.fn(),
    onAdjust: vi.fn(),
    onCreateAnother: vi.fn(),
  }
  const view = render(
    <MemoryRouter>
      <QueryClientProvider client={new QueryClient()}>
        <SpotifyPreviewResult
          titleId="title"
          outcome={{ mode: 'spotify', preview }}
          session={{
            ...newSpotifySession(preview.playlist.name),
            ...overrides,
            save,
          }}
          actions={actions}
          editing={null}
          requestedTrackCount={1}
          focusOnArrival={false}
          copied={false}
          {...handlers}
        />
      </QueryClientProvider>
    </MemoryRouter>,
  )
  return {
    actions,
    handlers,
    user: userEvent.setup(),
    container: view.container,
  }
}

function setupSettled(
  destination: Extract<SpotifySaveState, { phase: 'settled' }>['destination'],
  curation: TrackCuration,
) {
  useLocaleStore.getState().setLocale('en')
  const base = jazzPreview()
  const preview = { ...base, playlist: { ...base.playlist, tracks: jazzTracks } }
  render(
    <MemoryRouter>
      <QueryClientProvider client={new QueryClient()}>
        <SpotifyPreviewResult
          titleId="title"
          outcome={{ mode: 'spotify', preview }}
          session={{
            ...newSpotifySession(preview.playlist.name),
            save: { phase: 'settled', destination },
          }}
          actions={{
            setTitle: vi.fn(),
            setCoverOption: vi.fn(),
            save: vi.fn(),
            checkStatus: vi.fn(),
          }}
          editing={{ curation, canEdit: false, onChange: vi.fn() }}
          requestedTrackCount={3}
          focusOnArrival={false}
          copied={false}
          onCopy={vi.fn()}
          onGenerateAgain={vi.fn()}
          onAdjust={vi.fn()}
          onCreateAnother={vi.fn()}
        />
      </QueryClientProvider>
    </MemoryRouter>,
  )
}

describe('SpotifyPreviewResult after a save from another tab', () => {
  const notice = /already been sent to Spotify with a different selection/
  const withoutSecond = { removed: [{ position: 2, trackId: 'track-2' }] }

  it('shows the songs that were saved instead of the selection of this tab', () => {
    setupSettled({ ...publishedDestination, positions: [2] }, withoutSecond)

    expect(screen.getByText(notice)).toBeVisible()
    expect(screen.getByText('Second Light')).toBeVisible()
    expect(screen.queryByText('So What')).toBeNull()
    expect(screen.queryByText('Third Room')).toBeNull()
  })

  it('shows every song when the other save had no removals', () => {
    setupSettled(publishedDestination, withoutSecond)

    expect(screen.getByText(notice)).toBeVisible()
    expect(screen.getByText('Second Light')).toBeVisible()
  })

  it('shows the selection of an incomplete save', () => {
    setupSettled(
      {
        status: 'publish_incomplete',
        spotifyUrl: null,
        reason: 'outcome_unknown',
        positions: [3],
      },
      withoutSecond,
    )

    expect(screen.getByText(notice)).toBeVisible()
    expect(screen.getByText('Third Room')).toBeVisible()
    expect(screen.queryByText('So What')).toBeNull()
  })

  it('says nothing when the saved selection is the one of this tab', () => {
    setupSettled({ ...publishedDestination, positions: [1, 3] }, withoutSecond)

    expect(screen.queryByText(notice)).toBeNull()
    expect(screen.queryByText('Second Light')).toBeNull()
  })
})

describe('SpotifyPreviewResult', () => {
  it('shows an unsaved preview with an explicit Save action and no Spotify link', async () => {
    const { actions, user } = setup({ phase: 'idle' })

    expect(screen.getByText('Fuselist · not saved yet')).toBeVisible()
    expect(
      screen.getByRole('switch', { name: 'Add a cover image' }),
    ).toBeChecked()
    expect(screen.queryByRole('link', { name: /Open in Spotify/ })).toBeNull()
    await user.click(screen.getByRole('button', { name: 'Save to Spotify' }))
    expect(actions.save).toHaveBeenCalledOnce()
  })

  it.each([
    ['idle', { phase: 'idle' }],
    ['failed', { phase: 'failed', retryAt: null, error: new Error('x') }],
  ] as const)('shows the time left while the preview is unsaved (%s)', (_, save) => {
    setup(save)

    expect(screen.getByText(/^Expires in \d+ min$/)).toBeVisible()
  })

  it.each([
    ['saving', { phase: 'saving' }],
    ['reconciling', { phase: 'reconciling', exhausted: false }],
    ['published', { phase: 'settled', destination: publishedDestination }],
    ['expired', { phase: 'expired', mayHaveSaved: false }],
  ] as const)('shows no time left once the preview is not waiting to be saved (%s)', (_, save) => {
    setup(save)

    expect(screen.queryByText(/^Expires in/)).toBeNull()
  })

  it('lets the listener play unsaved preview tracks without a published playlist', () => {
    const { container } = setup({ phase: 'idle' })

    expect(screen.getByRole('tab', { name: 'Listen here' })).toHaveAttribute(
      'aria-selected',
      'true',
    )
    expect(screen.getByRole('tab', { name: 'Play on a device' })).toBeVisible()
    expect(container.querySelector('[data-spotify-embed-host]')).not.toBeNull()
    expect(screen.queryByRole('link', { name: /Open in Spotify/ })).toBeNull()
  })

  it('keeps Create another in the result actions after Save', async () => {
    const { handlers, user } = setup({ phase: 'idle' })

    const createAnother = screen.getByRole('button', {
      name: 'Create another',
    })
    const save = screen.getByRole('button', { name: 'Save to Spotify' })
    expect(createAnother).toBeVisible()
    expect(
      save.compareDocumentPosition(createAnother) &
        Node.DOCUMENT_POSITION_FOLLOWING,
    ).toBeTruthy()
    await user.click(createAnother)
    expect(handlers.onCreateAnother).toHaveBeenCalledOnce()
    expect(
      screen.getByRole('button', { name: 'Try different settings' }),
    ).toBeVisible()
  })

  it('credits Spotify for the track details of the preview next to the Last.fm credit', () => {
    setup({ phase: 'idle' })

    expect(screen.getAllByRole('img', { name: 'Content from Spotify' })).toHaveLength(1)
    expect(screen.getByRole('link', { name: /Powered by/ })).toBeVisible()
  })

  it('passes the cover option and the edited title to the session', async () => {
    const { actions, user } = setup({ phase: 'idle' })

    await user.click(screen.getByRole('switch', { name: 'Add a cover image' }))
    expect(actions.setCoverOption).toHaveBeenCalledWith(false)

    await user.click(screen.getByRole('button', { name: 'Edit title' }))
    await user.type(
      screen.getByRole('textbox', { name: 'Playlist title' }),
      '!',
    )
    expect(actions.setTitle).toHaveBeenLastCalledWith(
      expect.stringMatching(/!$/),
    )
  })

  it('locks the title and the Save action while saving', () => {
    setup({ phase: 'saving' })

    expect(screen.queryByRole('button', { name: 'Edit title' })).toBeNull()
    expect(
      screen.getByRole('button', { name: 'Saving to Spotify…' }),
    ).toBeDisabled()
    expect(
      screen.getByRole('switch', { name: 'Add a cover image' }),
    ).toBeDisabled()
    expect(screen.queryByRole('button', { name: 'Create another' })).toBeNull()
  })

  it('confirms a save in progress and offers no Save action', () => {
    setup({ phase: 'reconciling', exhausted: false })

    expect(
      screen.getAllByText(
        'Confirming whether the playlist was saved to Spotify…',
      ).length,
    ).toBeGreaterThan(0)
    expect(screen.queryByRole('button', { name: 'Save to Spotify' })).toBeNull()
    expect(screen.queryByRole('button', { name: 'Check status' })).toBeNull()
  })

  it('offers Check status, never Save, once the polling cap was reached', async () => {
    const { actions, user } = setup({ phase: 'reconciling', exhausted: true })

    expect(screen.queryByRole('button', { name: 'Save to Spotify' })).toBeNull()
    await user.click(screen.getByRole('button', { name: 'Check status' }))
    expect(actions.checkStatus).toHaveBeenCalledOnce()
  })

  it('keeps the preview and shows the error after a confirmed failure', () => {
    setup({
      phase: 'failed',
      retryAt: null,
      error: new ApiError('x', 502, {
        statusCode: 502,
        code: 'SPOTIFY_REQUEST_REJECTED',
        message: 'x',
      }),
    })

    expect(screen.getByRole('alert')).toHaveTextContent(/Spotify/)
    expect(
      screen.getByRole('button', { name: 'Save to Spotify' }),
    ).toBeEnabled()
  })

  it('asks to reconnect when authorization expired and keeps the preview', () => {
    setup({
      phase: 'failed',
      retryAt: null,
      error: new ApiError('x', 401, {
        statusCode: 401,
        code: 'SPOTIFY_REAUTH_REQUIRED',
        message: 'x',
      }),
    })

    expect(
      screen.getByRole('button', { name: 'Connect Spotify' }),
    ).toBeVisible()
    expect(screen.getByText(/The selection stays here/)).toBeVisible()
  })

  it('holds Save back until the wait of a rate limit has passed', () => {
    setup({
      phase: 'failed',
      retryAt: Date.now() + 60_000,
      error: new ApiError('x', 429, {
        statusCode: 429,
        code: 'RATE_LIMITED',
        message: 'x',
        details: { retryAfterSeconds: 60 },
      }),
    })

    expect(
      screen.getByRole('button', { name: 'Save to Spotify' }),
    ).toBeDisabled()
  })

  it('shows the saved outcome with copy link and the tracks', async () => {
    const { handlers, user } = setup({
      phase: 'settled',
      destination: publishedDestination,
    })

    expect(
      screen.getByRole('heading', { name: 'Saved to Spotify' }),
    ).toBeVisible()
    await user.click(screen.getByRole('button', { name: 'Copy link' }))
    expect(handlers.onCopy).toHaveBeenCalledWith(
      publishedDestination.spotifyUrl,
    )
    expect(screen.queryByRole('button', { name: 'Save to Spotify' })).toBeNull()
    expect(screen.queryByRole('switch')).toBeNull()
  })

  it('shows a cover notice when the cover could not be rendered', () => {
    setup(
      { phase: 'settled', destination: publishedDestination },
      { coverRenderFailed: true },
    )

    expect(screen.getByText('Couldn’t add the cover.')).toBeVisible()
  })

  it('shows an incomplete outcome without a link and without a Save action', () => {
    setup({
      phase: 'settled',
      destination: {
        status: 'publish_incomplete',
        spotifyUrl: null,
        reason: 'outcome_unknown',
      },
    })

    expect(screen.getByRole('alert')).toHaveTextContent(
      /may exist in your account/,
    )
    expect(screen.queryByRole('link', { name: /Open in Spotify/ })).toBeNull()
    expect(screen.queryByRole('button', { name: 'Save to Spotify' })).toBeNull()
  })

  it('explains an expired preview without promising the same songs and generates it again', async () => {
    const { handlers, user } = setup({ phase: 'expired', mayHaveSaved: false })

    expect(
      screen.getByRole('heading', { name: 'This Fuselist expired' }),
    ).toBeVisible()
    expect(
      screen.getAllByText(/the songs may be different/).length,
    ).toBeGreaterThan(0)
    await user.click(screen.getByRole('button', { name: 'Fuse again' }))
    expect(handlers.onGenerateAgain).toHaveBeenCalledOnce()
    expect(screen.queryByRole('button', { name: 'Save to Spotify' })).toBeNull()
  })

  it('does not claim nothing was saved when the preview vanished during a save', () => {
    setup({ phase: 'expired', mayHaveSaved: true })

    expect(
      screen.getByRole('heading', {
        name: 'This Fuselist is no longer available',
      }),
    ).toBeVisible()
    expect(
      screen.getAllByText(/check your playlists in Spotify/).length,
    ).toBeGreaterThan(0)
  })

  it('uses neutral copy when a preview that was never saved disappeared early', () => {
    setup({ phase: 'expired', mayHaveSaved: false, lostEarly: true })

    expect(
      screen.getByRole('heading', {
        name: 'This Fuselist is no longer available',
      }),
    ).toBeVisible()
    expect(
      screen.getAllByText(
        /We can’t find this Fuselist anymore\. You can fuse it again/,
      ).length,
    ).toBeGreaterThan(0)
    expect(screen.queryByText(/check your playlists in Spotify/)).toBeNull()
    expect(screen.queryByText(/unsaved Fuselists for about 30 minutes/)).toBeNull()
  })

  it('shows the generation error next to a restored previous preview', () => {
    setup({ phase: 'idle' }, { generationError: new Error('x') })

    expect(screen.getByRole('alert')).toHaveTextContent(
      'We couldn’t create a new Fuselist',
    )
    expect(
      screen.getByRole('button', { name: 'Save to Spotify' }),
    ).toBeEnabled()
  })

  it('moves focus to the heading when the preview arrives', () => {
    useLocaleStore.getState().setLocale('en')
    const preview = jazzPreview()
    render(
      <MemoryRouter>
        <QueryClientProvider client={new QueryClient()}>
          <SpotifyPreviewResult
            titleId="title"
            outcome={{ mode: 'spotify', preview }}
            session={newSpotifySession(preview.playlist.name)}
            actions={{
              setTitle: vi.fn(),
              setCoverOption: vi.fn(),
              save: vi.fn(),
              checkStatus: vi.fn(),
            }}
            editing={null}
            requestedTrackCount={1}
            focusOnArrival
            copied={false}
            onCopy={vi.fn()}
            onGenerateAgain={vi.fn()}
            onAdjust={vi.fn()}
            onCreateAnother={vi.fn()}
          />
        </QueryClientProvider>
      </MemoryRouter>,
    )

    expect(
      screen.getByRole('heading', { name: preview.playlist.name }),
    ).toHaveFocus()
  })
})
