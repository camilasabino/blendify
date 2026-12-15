import { act, render, waitFor } from '@testing-library/react'
import { useEffect, useState } from 'react'
import {
  setPlaybackStartedWaitMsForTests,
  useSpotifyEmbedController,
  type PlaybackAttemptResult,
} from '@/hooks/use-spotify-embed-controller'
import * as iframeApi from '@/lib/spotify-iframe-api'
import type { SpotifyEmbedController } from '@/lib/spotify-iframe-api'

type Listener = (event?: {
  data?: Record<string, unknown>
}) => void

function installControllerMock() {
  const listeners = new Map<string, Set<Listener>>()
  const controller: SpotifyEmbedController = {
    loadEntity: vi.fn(),
    loadUri: vi.fn(),
    play: vi.fn(),
    pause: vi.fn(),
    destroy: vi.fn(),
    addListener: vi.fn((event, callback) => {
      const set = listeners.get(event) ?? new Set()
      set.add(callback)
      listeners.set(event, set)
    }),
    removeListener: vi.fn((event, callback) => {
      if (!callback) {
        listeners.delete(event)
        return
      }
      listeners.get(event)?.delete(callback)
    }),
  }

  vi.spyOn(iframeApi, 'loadSpotifyIFrameAPI').mockResolvedValue({
    createController: (_element, _options, callback) => {
      callback(controller)
    },
  })

  return {
    controller,
    emit(event: string, data?: Record<string, unknown>) {
      listeners.get(event)?.forEach((listener) => {
        listener({ data })
      })
    },
  }
}

function EmbedHarness({
  onReady,
  onPlaybackConfirmed,
}: Readonly<{
  onReady: (api: {
    playEntity: (trackId: string) => Promise<PlaybackAttemptResult>
  }) => void
  onPlaybackConfirmed?: (trackUri: string) => void
}>) {
  const embed = useSpotifyEmbedController({
    enabled: true,
    seedTrackId: 'track-1',
    onPlaybackConfirmed,
  })
  const [published, setPublished] = useState(false)

  useEffect(() => {
    if (embed.status === 'ready' && !published) {
      setPublished(true)
      onReady({ playEntity: embed.playEntity })
    }
  }, [embed, onReady, published])

  return <div ref={embed.containerRef} data-testid="embed-host" />
}

describe('useSpotifyEmbedController playback confirmation', () => {
  beforeEach(() => {
    setPlaybackStartedWaitMsForTests(40)
  })

  afterEach(() => {
    setPlaybackStartedWaitMsForTests(2_500)
    vi.restoreAllMocks()
    iframeApi.resetSpotifyIFrameAPIForTests()
  })

  it('confirms playback before the timeout', async () => {
    const { emit, controller } = installControllerMock()
    const confirmed = vi.fn()
    let playEntity!: (trackId: string) => Promise<PlaybackAttemptResult>

    render(
      <EmbedHarness
        onPlaybackConfirmed={confirmed}
        onReady={(api) => {
          playEntity = api.playEntity
        }}
      />,
    )

    await waitFor(() => {
      expect(playEntity).toBeTypeOf('function')
    })

    let result: PlaybackAttemptResult = 'unavailable'
    await act(async () => {
      const pending = playEntity('track-2')
      emit('playback_started', { playingURI: 'spotify:track:track-2' })
      result = await pending
    })

    expect(result).toBe('started')
    expect(confirmed).toHaveBeenCalledWith('spotify:track:track-2')
    expect(controller.loadEntity).toHaveBeenCalledWith('spotify:track:track-2')
  })

  it('clears late confirmation after an unconfirmed timeout', async () => {
    const { emit } = installControllerMock()
    const confirmed = vi.fn()
    let playEntity!: (trackId: string) => Promise<PlaybackAttemptResult>

    render(
      <EmbedHarness
        onPlaybackConfirmed={confirmed}
        onReady={(api) => {
          playEntity = api.playEntity
        }}
      />,
    )

    await waitFor(() => {
      expect(playEntity).toBeTypeOf('function')
    })

    let result: PlaybackAttemptResult = 'unavailable'
    await act(async () => {
      result = await playEntity('track-2')
    })
    expect(result).toBe('unconfirmed')

    await act(async () => {
      emit('playback_update', {
        playingURI: 'spotify:track:track-2',
        isPaused: false,
        isBuffering: false,
        position: 180,
      })
    })

    expect(confirmed).toHaveBeenCalledWith('spotify:track:track-2')
  })

  it('ignores buffering and voluntary pause updates', async () => {
    const { emit } = installControllerMock()
    const confirmed = vi.fn()
    let playEntity!: (trackId: string) => Promise<PlaybackAttemptResult>

    render(
      <EmbedHarness
        onPlaybackConfirmed={confirmed}
        onReady={(api) => {
          playEntity = api.playEntity
        }}
      />,
    )

    await waitFor(() => {
      expect(playEntity).toBeTypeOf('function')
    })

    await act(async () => {
      void playEntity('track-2')
      emit('playback_update', {
        playingURI: 'spotify:track:track-2',
        isPaused: false,
        isBuffering: true,
      })
      emit('playback_update', {
        playingURI: 'spotify:track:track-2',
        isPaused: true,
        isBuffering: false,
      })
    })

    expect(confirmed).not.toHaveBeenCalled()
  })

  it('supersedes older attempts and ignores their late events', async () => {
    const { emit } = installControllerMock()
    let playEntity!: (trackId: string) => Promise<PlaybackAttemptResult>

    render(
      <EmbedHarness
        onReady={(api) => {
          playEntity = api.playEntity
        }}
      />,
    )

    await waitFor(() => {
      expect(playEntity).toBeTypeOf('function')
    })

    let first: Promise<PlaybackAttemptResult>
    let second: Promise<PlaybackAttemptResult>
    await act(async () => {
      first = playEntity('track-1')
      second = playEntity('track-2')
      emit('playback_started', { playingURI: 'spotify:track:track-1' })
      emit('playback_started', { playingURI: 'spotify:track:track-2' })
    })

    await expect(first!).resolves.toBe('superseded')
    await expect(second!).resolves.toBe('started')
  })

  it('treats a repeated selection as a fresh attempt', async () => {
    const { emit, controller } = installControllerMock()
    let playEntity!: (trackId: string) => Promise<PlaybackAttemptResult>

    render(
      <EmbedHarness
        onReady={(api) => {
          playEntity = api.playEntity
        }}
      />,
    )

    await waitFor(() => {
      expect(playEntity).toBeTypeOf('function')
    })

    await act(async () => {
      const first = playEntity('track-2')
      emit('playback_started', { playingURI: 'spotify:track:track-2' })
      await first
    })

    let secondResult: PlaybackAttemptResult = 'unavailable'
    await act(async () => {
      const second = playEntity('track-2')
      emit('playback_started', { playingURI: 'spotify:track:track-2' })
      secondResult = await second
    })

    expect(secondResult).toBe('started')
    expect(controller.play).toHaveBeenCalledTimes(2)
  })

  it('does not confirm obsolete track events', async () => {
    const { emit } = installControllerMock()
    const confirmed = vi.fn()
    let playEntity!: (trackId: string) => Promise<PlaybackAttemptResult>

    render(
      <EmbedHarness
        onPlaybackConfirmed={confirmed}
        onReady={(api) => {
          playEntity = api.playEntity
        }}
      />,
    )

    await waitFor(() => {
      expect(playEntity).toBeTypeOf('function')
    })

    await act(async () => {
      void playEntity('track-2')
      emit('playback_started', { playingURI: 'spotify:track:track-1' })
    })

    expect(confirmed).not.toHaveBeenCalled()
  })
})
