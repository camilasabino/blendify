import { act, render, screen, waitFor } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import type { TrackDto } from '@blendify/contracts'
import { InPagePlaylistPlayer } from '@/components/playlist/in-page-playlist-player'
import { setPlaybackStartedWaitMsForTests } from '@/hooks/use-spotify-embed-controller'
import * as iframeApi from '@/lib/spotify-iframe-api'
import type { SpotifyEmbedController } from '@/lib/spotify-iframe-api'

const tracks: TrackDto[] = [
  {
    id: 'track1id0000000000001',
    name: 'First song',
    artistId: 'artist1',
    artistName: 'First artist',
    durationMs: 180_000,
    popularity: 50,
    uri: 'spotify:track:track1id0000000000001',
    externalUrl: 'https://open.spotify.com/track/track1id0000000000001',
  },
  {
    id: 'track2id0000000000002',
    name: 'Second song',
    artistId: 'artist2',
    artistName: 'Second artist',
    durationMs: 200_000,
    popularity: 40,
    uri: 'spotify:track:track2id0000000000002',
    externalUrl: 'https://open.spotify.com/track/track2id0000000000002',
  },
]

type Listener = (event?: {
  data?: Record<string, unknown>
}) => void

function mockController() {
  const listeners = new Map<string, Set<Listener>>()
  const loadEntity = vi.fn<SpotifyEmbedController['loadEntity']>()
  const play = vi.fn<SpotifyEmbedController['play']>()
  const destroy = vi.fn<SpotifyEmbedController['destroy']>()

  vi.spyOn(iframeApi, 'loadSpotifyIFrameAPI').mockResolvedValue({
    createController: (_element, _options, callback) => {
      callback({
        loadEntity,
        loadUri: vi.fn(),
        play,
        pause: vi.fn(),
        destroy,
        addListener: (event, handler) => {
          const set = listeners.get(event) ?? new Set()
          set.add(handler)
          listeners.set(event, set)
        },
        removeListener: (event, handler) => {
          if (!handler) {
            listeners.delete(event)
            return
          }
          listeners.get(event)?.delete(handler)
        },
      })
    },
  })

  return {
    loadEntity,
    play,
    destroy,
    emit(event: string, data?: Record<string, unknown>) {
      listeners.get(event)?.forEach((listener) => {
        listener({ data })
      })
    },
  }
}

describe('InPagePlaylistPlayer iFrame API', () => {
  beforeEach(() => {
    setPlaybackStartedWaitMsForTests(40)
  })

  afterEach(() => {
    setPlaybackStartedWaitMsForTests(2_500)
    vi.restoreAllMocks()
    iframeApi.resetSpotifyIFrameAPIForTests()
  })

  it('loads a track through loadEntity and play on selection', async () => {
    const { loadEntity, play, emit } = mockController()
    const user = userEvent.setup()
    render(<InPagePlaylistPlayer tracks={tracks} />)

    await waitFor(() => {
      expect(iframeApi.loadSpotifyIFrameAPI).toHaveBeenCalledTimes(1)
    })

    await user.click(screen.getByRole('button', { name: /Second song/i }))
    await act(async () => {
      emit('playback_started', { playingURI: 'spotify:track:track2id0000000000002' })
    })

    await waitFor(() => {
      expect(loadEntity).toHaveBeenCalledWith('spotify:track:track2id0000000000002')
      expect(play).toHaveBeenCalled()
    })
    expect(
      screen.queryByText(/If playback doesn’t start/i),
    ).not.toBeInTheDocument()

    await user.click(screen.getByRole('button', { name: /Second song/i }))
    await act(async () => {
      emit('playback_started', { playingURI: 'spotify:track:track2id0000000000002' })
    })
    await waitFor(() => {
      expect(loadEntity).toHaveBeenCalledTimes(2)
      expect(play).toHaveBeenCalledTimes(2)
    })
  })

  it('clears the play hint when native playback is confirmed late', async () => {
    const { emit } = mockController()
    const user = userEvent.setup()
    render(<InPagePlaylistPlayer tracks={tracks} />)

    await waitFor(() => {
      expect(iframeApi.loadSpotifyIFrameAPI).toHaveBeenCalled()
    })

    await user.click(screen.getByRole('button', { name: /Second song/i }))
    expect(
      await screen.findByText(/If playback doesn’t start/i),
    ).toBeVisible()

    await act(async () => {
      emit('playback_update', {
        playingURI: 'spotify:track:track2id0000000000002',
        isPaused: false,
        isBuffering: false,
        position: 40,
      })
    })

    await waitFor(() => {
      expect(
        screen.queryByText(/If playback doesn’t start/i),
      ).not.toBeInTheDocument()
    })
  })

  it('exposes an explicit Open in Spotify link per track', async () => {
    mockController()
    render(<InPagePlaylistPlayer tracks={tracks} />)

    const openLinks = await screen.findAllByRole('link', {
      name: /Open .* in Spotify/i,
    })
    expect(openLinks[0]).toHaveAttribute(
      'href',
      'https://open.spotify.com/track/track1id0000000000001',
    )
    expect(openLinks[0]).toHaveAttribute('title', 'Open in Spotify')
    expect(openLinks[0]).not.toHaveTextContent('Open in Spotify')
  })

  it('falls back to a static iframe when the API fails', async () => {
    vi.spyOn(iframeApi, 'loadSpotifyIFrameAPI').mockRejectedValue(
      new Error('offline'),
    )
    const { container } = render(<InPagePlaylistPlayer tracks={tracks} />)

    await waitFor(() => {
      const iframe = container.querySelector('iframe')
      expect(iframe?.getAttribute('src')).toContain(
        '/embed/track/track1id0000000000001',
      )
      expect(iframe?.getAttribute('src')).not.toContain('autoplay=1')
    })
  })

  it('keeps the latest rapid selection', async () => {
    const { loadEntity, emit } = mockController()
    const user = userEvent.setup()
    render(<InPagePlaylistPlayer tracks={tracks} />)

    await waitFor(() => {
      expect(iframeApi.loadSpotifyIFrameAPI).toHaveBeenCalled()
    })

    await user.click(screen.getByRole('button', { name: /First song/i }))
    await user.click(screen.getByRole('button', { name: /Second song/i }))
    await act(async () => {
      emit('playback_started', { playingURI: 'spotify:track:track2id0000000000002' })
    })

    await waitFor(() => {
      expect(loadEntity).toHaveBeenLastCalledWith('spotify:track:track2id0000000000002')
    })
  })

  it('destroys the controller on unmount', async () => {
    const { destroy } = mockController()
    const { unmount } = render(<InPagePlaylistPlayer tracks={tracks} />)
    await waitFor(() => {
      expect(iframeApi.loadSpotifyIFrameAPI).toHaveBeenCalled()
    })
    unmount()
    expect(destroy).toHaveBeenCalled()
  })
})
