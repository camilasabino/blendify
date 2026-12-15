import { afterEach, describe, expect, it, vi } from 'vitest'
import {
  loadSpotifyIFrameAPI,
  resetSpotifyIFrameAPIForTests,
  SPOTIFY_IFRAME_API_SRC,
  trackEmbedEntity,
  type SpotifyIFrameAPI,
} from '@/lib/spotify-iframe-api'

describe('spotify iframe api loader', () => {
  afterEach(() => {
    resetSpotifyIFrameAPIForTests()
    document
      .querySelectorAll(`script[src="${SPOTIFY_IFRAME_API_SRC}"]`)
      .forEach((node) => node.remove())
    vi.useRealTimers()
  })

  it('builds track embed entities for the controller', () => {
    expect(trackEmbedEntity('abc123')).toBe('spotify:track:abc123')
  })

  it('loads the official script once and reuses the API', async () => {
    const first = loadSpotifyIFrameAPI(1000)
    const second = loadSpotifyIFrameAPI(1000)

    expect(document.querySelectorAll(`script[src="${SPOTIFY_IFRAME_API_SRC}"]`)).toHaveLength(
      1,
    )

    const api: SpotifyIFrameAPI = {
      createController: vi.fn(),
    }
    ;(
      window as Window & {
        onSpotifyIframeApiReady?: (api: SpotifyIFrameAPI) => void
      }
    ).onSpotifyIframeApiReady?.(api)

    await expect(first).resolves.toBe(api)
    await expect(second).resolves.toBe(api)
    expect(
      document.querySelectorAll(`script[src="${SPOTIFY_IFRAME_API_SRC}"]`),
    ).toHaveLength(1)
  })

  it('rejects when the script times out', async () => {
    vi.useFakeTimers()
    const pending = loadSpotifyIFrameAPI(25)
    const expectation = expect(pending).rejects.toThrow(/Timed out/i)
    await vi.advanceTimersByTimeAsync(30)
    await expectation
    vi.useRealTimers()
  })
})

