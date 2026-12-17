import { act, render, screen, waitFor } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import type { TrackDto } from '@melofuse/contracts'
import { InPagePlaylistPlayer } from '@/components/playlist/in-page-playlist-player'
import { setPlaybackStartedWaitMsForTests } from '@/hooks/use-spotify-embed-controller'
import { useLocaleStore } from '@/i18n/use-locale'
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
  const pause = vi.fn<SpotifyEmbedController['pause']>()
  const destroy = vi.fn<SpotifyEmbedController['destroy']>()

  vi.spyOn(iframeApi, 'loadSpotifyIFrameAPI').mockResolvedValue({
    createController: (_element, _options, callback) => {
      callback({
        loadEntity,
        loadUri: vi.fn(),
        play,
        pause,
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
    pause,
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

  it('replaces the loaded song without recreating the embed when it is removed', async () => {
    const { loadEntity, destroy } = mockController()
    const user = userEvent.setup()
    const { rerender } = render(<InPagePlaylistPlayer tracks={tracks} />)
    await waitFor(() => {
      expect(iframeApi.loadSpotifyIFrameAPI).toHaveBeenCalledTimes(1)
    })
    await user.click(screen.getByRole('button', { name: /Second song/i }))
    await waitFor(() => {
      expect(loadEntity).toHaveBeenCalledTimes(1)
    })

    rerender(<InPagePlaylistPlayer tracks={[tracks[0]]} />)

    expect(screen.queryByRole('button', { name: /Second song/i })).toBeNull()
    expect(loadEntity).toHaveBeenLastCalledWith(tracks[0].uri)
    expect(destroy).not.toHaveBeenCalled()
    expect(iframeApi.loadSpotifyIFrameAPI).toHaveBeenCalledTimes(1)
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

describe('InPagePlaylistPlayer when songs are removed', () => {
  const third: TrackDto = {
    ...tracks[1],
    id: 'track3id0000000000003',
    name: 'Third song',
    uri: 'spotify:track:track3id0000000000003',
  }
  const all = [...tracks, third]
  const [first, second] = all

  afterEach(() => {
    vi.restoreAllMocks()
    iframeApi.resetSpotifyIFrameAPIForTests()
  })

  async function renderWithSelection(track: TrackDto, state: 'playing' | 'paused') {
    const controller = mockController()
    const user = userEvent.setup()
    const view = render(<InPagePlaylistPlayer tracks={all} />)
    await act(async () => {})

    await user.click(screen.getByRole('button', { name: new RegExp(track.name) }))
    await act(async () => {
      controller.emit('playback_started', { playingURI: track.uri })
    })
    if (state === 'paused') {
      await act(async () => {
        controller.emit('playback_update', { playingURI: track.uri, isPaused: true })
      })
    }
    controller.loadEntity.mockClear()
    controller.play.mockClear()
    controller.pause.mockClear()

    return {
      ...controller,
      keep: (kept: TrackDto[]) => {
        view.rerender(<InPagePlaylistPlayer tracks={kept} />)
      },
    }
  }

  function expectSelected(track: TrackDto) {
    expect(screen.getByRole('button', { current: true })).toHaveTextContent(track.name)
  }

  it('continues with the next kept song when the playing song is removed', async () => {
    const player = await renderWithSelection(second, 'playing')

    player.keep([first, third])

    expect(player.loadEntity).toHaveBeenCalledExactlyOnceWith(third.uri)
    expect(player.play).toHaveBeenCalledTimes(1)
    expectSelected(third)
  })

  it('stops and selects a kept song when the playing song has no next one', async () => {
    const player = await renderWithSelection(third, 'playing')

    player.keep([first, second])

    expect(player.pause).toHaveBeenCalled()
    expect(player.loadEntity).toHaveBeenCalledExactlyOnceWith(second.uri)
    expect(player.play).not.toHaveBeenCalled()
    expectSelected(second)
  })

  it('does not start playback when the removed song was paused', async () => {
    const player = await renderWithSelection(second, 'paused')

    player.keep([first, third])

    expect(player.loadEntity).toHaveBeenCalledExactlyOnceWith(third.uri)
    expect(player.play).not.toHaveBeenCalled()
    expectSelected(third)
  })

  it('does not interrupt playback when another song is removed', async () => {
    const player = await renderWithSelection(second, 'playing')

    player.keep([second, third])

    expect(player.loadEntity).not.toHaveBeenCalled()
    expect(player.play).not.toHaveBeenCalled()
    expect(player.pause).not.toHaveBeenCalled()
    expectSelected(second)
  })

  it('does not start the restored song when a removal is undone', async () => {
    const player = await renderWithSelection(second, 'playing')
    player.keep([first, third])
    player.loadEntity.mockClear()
    player.play.mockClear()

    player.keep(all)

    expect(player.loadEntity).not.toHaveBeenCalled()
    expect(player.play).not.toHaveBeenCalled()
    expectSelected(third)
  })
})

describe('InPagePlaylistPlayer published playlist embed', () => {
  afterEach(() => {
    useLocaleStore.getState().setLocale('en')
  })

  it.each([
    ['en', 'Listen to your playlist'],
    ['es', 'Escucha tu playlist'],
    ['pt', 'Ouça sua playlist'],
  ] as const)('names the iframe as a playlist in %s', (locale, title) => {
    useLocaleStore.getState().setLocale(locale)
    render(<InPagePlaylistPlayer tracks={[]} spotifyId="playlist-1" />)

    const frame = screen.getByTitle(title)
    expect(frame.tagName).toBe('IFRAME')
    expect(frame).toHaveAttribute(
      'src',
      expect.stringContaining('playlist-1'),
    )
    expect(frame.getAttribute('title')).not.toMatch(/Fuselist/i)
  })
})
