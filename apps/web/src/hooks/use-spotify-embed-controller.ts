import { useEffect, useRef, useState } from 'react'
import {
  createSpotifyEmbedController,
  loadSpotifyIFrameAPI,
  trackEmbedEntity,
  type SpotifyEmbedController,
} from '@/lib/spotify-iframe-api'

export type EmbedControllerStatus =
  | 'loading'
  | 'ready'
  | 'fallback'
  | 'unavailable'

export type PlaybackAttemptResult =
  | 'started'
  | 'unconfirmed'
  | 'unavailable'
  | 'superseded'

type UseSpotifyEmbedControllerOptions = Readonly<{
  enabled: boolean
  seedTrackId: string | null
  height?: number
  onPlaybackConfirmed?: (trackUri: string) => void
}>

type PlaybackEventPayload = Readonly<{
  playingURI?: unknown
  isPaused?: unknown
  isBuffering?: unknown
  position?: unknown
}>

type PendingAttempt = {
  generation: number
  trackUri: string
  timerId: number | null
  resolve: (result: PlaybackAttemptResult) => void
}

export let PLAYBACK_STARTED_WAIT_MS = 2_500

export function setPlaybackStartedWaitMsForTests(ms: number) {
  PLAYBACK_STARTED_WAIT_MS = ms
}

function asTrackUri(value: unknown): string | null {
  return typeof value === 'string' && value.startsWith('spotify:track:')
    ? value
    : null
}

function isPlayingUpdate(data: PlaybackEventPayload | undefined): boolean {
  if (!data) {
    return false
  }
  if (data.isPaused === true || data.isBuffering === true) {
    return false
  }
  return true
}

export function useSpotifyEmbedController({
  enabled,
  seedTrackId,
  height = 152,
  onPlaybackConfirmed,
}: UseSpotifyEmbedControllerOptions) {
  const containerRef = useRef<HTMLDivElement | null>(null)
  const controllerRef = useRef<SpotifyEmbedController | null>(null)
  const generationRef = useRef(0)
  const pendingRef = useRef<PendingAttempt | null>(null)
  const loadedUriRef = useRef<string | null>(null)
  const playingRef = useRef(false)
  const onConfirmedRef = useRef(onPlaybackConfirmed)
  onConfirmedRef.current = onPlaybackConfirmed
  const statusRef = useRef<EmbedControllerStatus>(
    enabled && seedTrackId ? 'loading' : 'unavailable',
  )
  const [status, setStatus] = useState<EmbedControllerStatus>(
    statusRef.current,
  )

  function updateStatus(next: EmbedControllerStatus) {
    statusRef.current = next
    setStatus(next)
  }

  function clearPendingTimer() {
    const pending = pendingRef.current
    if (pending?.timerId != null) {
      window.clearTimeout(pending.timerId)
      pending.timerId = null
    }
  }

  function settlePending(
    result: PlaybackAttemptResult,
    generation?: number,
  ) {
    const pending = pendingRef.current
    if (!pending) {
      return
    }
    if (generation != null && pending.generation !== generation) {
      return
    }
    clearPendingTimer()
    pendingRef.current = null
    pending.resolve(result)
  }

  function confirmPlayback(trackUri: string) {
    const pending = pendingRef.current
    if (pending && pending.trackUri !== trackUri) {
      return
    }
    if (pending) {
      settlePending('started', pending.generation)
    }
    onConfirmedRef.current?.(trackUri)
  }

  useEffect(() => {
    if (!enabled || !seedTrackId) {
      updateStatus('unavailable')
      return
    }

    const container = containerRef.current
    if (!container) {
      updateStatus('fallback')
      return
    }

    let cancelled = false
    updateStatus('loading')

    const element = document.createElement('div')
    container.replaceChildren(element)

    function handlePlaybackStarted(event?: { data?: PlaybackEventPayload }) {
      if (cancelled) {
        return
      }
      const trackUri = asTrackUri(event?.data?.playingURI)
      if (!trackUri) {
        return
      }
      if (trackUri === loadedUriRef.current) {
        playingRef.current = true
      }
      confirmPlayback(trackUri)
    }

    function handlePlaybackUpdate(event?: { data?: PlaybackEventPayload }) {
      if (cancelled) {
        return
      }
      const data = event?.data
      const trackUri = asTrackUri(data?.playingURI)
      if (trackUri && trackUri === loadedUriRef.current) {
        playingRef.current = data?.isPaused !== true
      }
      if (!trackUri || !isPlayingUpdate(data)) {
        return
      }
      confirmPlayback(trackUri)
    }

    void loadSpotifyIFrameAPI()
      .then((api) =>
        createSpotifyEmbedController(api, element, {
          uri: trackEmbedEntity(seedTrackId),
          width: '100%',
          height,
        }),
      )
      .then((controller) => {
        if (cancelled) {
          controller.destroy()
          return
        }
        controllerRef.current = controller
        const seedUri = trackEmbedEntity(seedTrackId)
        loadedUriRef.current ??= seedUri
        if (loadedUriRef.current !== seedUri) {
          controller.loadEntity(loadedUriRef.current)
        }
        controller.addListener('ready', () => {
          if (!cancelled) {
            updateStatus('ready')
          }
        })
        controller.addListener('playback_started', handlePlaybackStarted)
        controller.addListener('playback_update', handlePlaybackUpdate)
        updateStatus('ready')
      })
      .catch(() => {
        if (!cancelled) {
          controllerRef.current = null
          updateStatus('fallback')
        }
      })

    return () => {
      cancelled = true
      loadedUriRef.current = null
      playingRef.current = false
      generationRef.current += 1
      settlePending('superseded')
      const controller = controllerRef.current
      controllerRef.current = null
      try {
        controller?.removeListener('playback_started', handlePlaybackStarted)
        controller?.removeListener('playback_update', handlePlaybackUpdate)
        controller?.destroy()
      } catch {
        // Controller may already be gone after a failed init.
      }
      container.replaceChildren()
    }
  }, [enabled, height, seedTrackId])

  function playEntity(trackId: string): Promise<PlaybackAttemptResult> {
    const controller = controllerRef.current
    if (!controller || statusRef.current !== 'ready') {
      return Promise.resolve('unavailable')
    }

    const previous = pendingRef.current
    if (previous) {
      clearPendingTimer()
      pendingRef.current = null
      previous.resolve('superseded')
    }

    const generation = ++generationRef.current
    const trackUri = trackEmbedEntity(trackId)
    loadedUriRef.current = trackUri
    playingRef.current = false

    return new Promise<PlaybackAttemptResult>((resolve) => {
      const attempt: PendingAttempt = {
        generation,
        trackUri,
        timerId: null,
        resolve,
      }
      pendingRef.current = attempt

      try {
        controller.loadEntity(trackUri)
        controller.play()
      } catch {
        settlePending('unavailable', generation)
        return
      }

      if (PLAYBACK_STARTED_WAIT_MS <= 0) {
        if (pendingRef.current?.generation === generation) {
          settlePending('unconfirmed', generation)
        }
        return
      }

      attempt.timerId = window.setTimeout(() => {
        settlePending('unconfirmed', generation)
      }, PLAYBACK_STARTED_WAIT_MS)
    })
  }

  function pause() {
    try {
      controllerRef.current?.pause()
    } catch {
      // Ignore pause failures during teardown.
    }
  }

  function loadPaused(trackId: string) {
    generationRef.current += 1
    settlePending('superseded')
    loadedUriRef.current = trackEmbedEntity(trackId)
    playingRef.current = false
    try {
      controllerRef.current?.pause()
      controllerRef.current?.loadEntity(loadedUriRef.current)
    } catch {
      return
    }
  }

  function isPlaying(): boolean {
    return playingRef.current || pendingRef.current !== null
  }

  return {
    containerRef,
    status,
    playEntity,
    loadPaused,
    isPlaying,
    pause,
  }
}
