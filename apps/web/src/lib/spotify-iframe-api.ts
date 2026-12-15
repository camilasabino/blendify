export const SPOTIFY_IFRAME_API_SRC =
  'https://open.spotify.com/embed/iframe-api/v1'

const IFRAME_API_TIMEOUT_MS = 10_000

export type SpotifyEmbedController = {
  loadEntity: (
    spotifyUriOrUrl: string,
    preferVideo?: boolean,
    startAt?: number,
  ) => void
  loadUri: (
    spotifyUri: string,
    preferVideo?: boolean,
    startAt?: number,
    theme?: string,
  ) => void
  play: () => void
  pause: () => void
  destroy: () => void
  addListener: (
    event: string,
    callback: (event?: { data?: Record<string, unknown> }) => void,
  ) => void
  removeListener: (
    event: string,
    callback?: (event?: { data?: Record<string, unknown> }) => void,
  ) => void
}

export type SpotifyIFrameAPI = {
  createController: (
    element: HTMLElement,
    options: {
      uri?: string
      url?: string
      width?: number | string
      height?: number | string
    },
    callback: (controller: SpotifyEmbedController) => void,
  ) => void
}

type SpotifyEmbedKind = 'track' | 'playlist'

type SpotifyIFrameWindow = Window & {
  onSpotifyIframeApiReady?: (api: SpotifyIFrameAPI) => void
  __blendifySpotifyIFrameAPI?: SpotifyIFrameAPI
  __blendifySpotifyIFrameAPIPromise?: Promise<SpotifyIFrameAPI>
}

export function trackEmbedEntity(trackId: string): string {
  return `spotify:track:${trackId}`
}

export function spotifyEmbedSrc(kind: SpotifyEmbedKind, id: string): string {
  return `https://open.spotify.com/embed/${kind}/${encodeURIComponent(id)}?utm_source=generator&theme=0`
}

export function createSpotifyEmbedController(
  api: SpotifyIFrameAPI,
  element: HTMLElement,
  options: {
    uri?: string
    url?: string
    width?: number | string
    height?: number | string
  },
): Promise<SpotifyEmbedController> {
  return new Promise((resolve, reject) => {
    try {
      api.createController(element, options, resolve)
    } catch (error) {
      reject(error)
    }
  })
}

export function loadSpotifyIFrameAPI(
  timeoutMs = IFRAME_API_TIMEOUT_MS,
): Promise<SpotifyIFrameAPI> {
  if (typeof window === 'undefined') {
    return Promise.reject(new Error('Spotify iFrame API requires a browser.'))
  }

  const win = window as SpotifyIFrameWindow
  if (win.__blendifySpotifyIFrameAPI) {
    return Promise.resolve(win.__blendifySpotifyIFrameAPI)
  }
  if (win.__blendifySpotifyIFrameAPIPromise) {
    return win.__blendifySpotifyIFrameAPIPromise
  }

  win.__blendifySpotifyIFrameAPIPromise = new Promise<SpotifyIFrameAPI>(
    (resolve, reject) => {
      let settled = false

      function finish(api: SpotifyIFrameAPI) {
        if (settled) {
          return
        }
        settled = true
        win.__blendifySpotifyIFrameAPI = api
        resolve(api)
      }

      function fail(error: Error) {
        if (settled) {
          return
        }
        settled = true
        win.__blendifySpotifyIFrameAPIPromise = undefined
        reject(error)
      }

      const previous = win.onSpotifyIframeApiReady
      win.onSpotifyIframeApiReady = (api) => {
        previous?.(api)
        finish(api)
      }

      const existing = document.querySelector<HTMLScriptElement>(
        `script[src="${SPOTIFY_IFRAME_API_SRC}"]`,
      )
      if (!existing) {
        const script = document.createElement('script')
        script.src = SPOTIFY_IFRAME_API_SRC
        script.async = true
        script.onerror = () => {
          fail(new Error('Failed to load the Spotify iFrame API script.'))
        }
        document.body.appendChild(script)
      }

      window.setTimeout(() => {
        fail(new Error('Timed out loading the Spotify iFrame API.'))
      }, timeoutMs)
    },
  )

  return win.__blendifySpotifyIFrameAPIPromise
}

export function resetSpotifyIFrameAPIForTests() {
  if (typeof window === 'undefined') {
    return
  }
  const win = window as SpotifyIFrameWindow
  delete win.__blendifySpotifyIFrameAPI
  delete win.__blendifySpotifyIFrameAPIPromise
  delete win.onSpotifyIframeApiReady
}
