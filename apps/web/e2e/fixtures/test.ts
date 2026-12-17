import { test as base, expect, type BrowserContext } from '@playwright/test'
import { NetworkGuard } from '../isolation/network-guard'
import { recordQaNetworkDiagnostic } from './qa-network-diagnostic'
import { redactUrlsInText } from './qa-redaction'

/**
 * Every test in this suite mocks Spotify/Last.fm/Soundiiz at the API
 * boundary, so a clean run should never throw in the browser. This fixture
 * fails any test where the page raised an uncaught exception.
 */
const SPOTIFY_EMBED_NOISE = /sendMetric before initSemanticMetrics/i

const SPOTIFY_IFRAME_API_STUB = `
(function () {
  var api = {
    createController: function (element, options, callback) {
      var listeners = {}
      var controller = {
        loadEntity: function () {},
        loadUri: function () {},
        play: function () {},
        pause: function () {},
        destroy: function () {},
        addListener: function (event, cb) {
          ;(listeners[event] = listeners[event] || []).push(cb)
        },
        removeListener: function (event, cb) {
          if (!listeners[event]) {
            return
          }
          if (!cb) {
            delete listeners[event]
            return
          }
          listeners[event] = listeners[event].filter(function (handler) {
            return handler !== cb
          })
        },
      }
      if (element && !element.querySelector('iframe')) {
        var iframe = document.createElement('iframe')
        iframe.title = 'Spotify embed stub'
        iframe.src =
          options && options.url
            ? options.url
            : 'https://open.spotify.com/embed/track/stub'
        element.appendChild(iframe)
      }
      callback(controller)
    },
  }
  if (typeof window.onSpotifyIframeApiReady === 'function') {
    window.onSpotifyIframeApiReady(api)
  }
})();
`

async function stubSpotifyEmbeds(context: BrowserContext): Promise<void> {
  await context.route(
    'https://open.spotify.com/embed/iframe-api/**',
    (route) =>
      route.fulfill({
        status: 200,
        contentType: 'application/javascript',
        body: SPOTIFY_IFRAME_API_STUB,
      }),
  )
  await context.route('https://open.spotify.com/embed/**', (route) => {
    if (route.request().url().includes('/embed/iframe-api/')) {
      return route.fallback()
    }
    return route.fulfill({
      status: 200,
      contentType: 'text/html',
      body: '<!doctype html><title>Spotify embed stub</title><body>stub</body>',
    })
  })
}

export const test = base.extend<{
  networkGuard: NetworkGuard
  failOnPageErrors: void
  qaNetworkDiagnostic: void
}>({
  networkGuard: async ({ baseURL }, provide) => {
    await provide(new NetworkGuard(baseURL))
  },
  context: async ({ context, networkGuard }, provide) => {
    await networkGuard.install(context)
    await stubSpotifyEmbeds(context)
    await provide(context)
    networkGuard.assertNothingBlocked()
  },
  failOnPageErrors: [
    async ({ page }, use) => {
      const errors: Error[] = []
      page.on('pageerror', (error) => {
        if (SPOTIFY_EMBED_NOISE.test(error.message)) {
          return
        }
        errors.push(error)
      })
      await use()
      expect(
        errors.map((error) => redactUrlsInText(error.message)),
        'Page raised unexpected uncaught errors',
      ).toEqual([])
    },
    { auto: true },
  ],
  qaNetworkDiagnostic: [
    async ({ page }, use, testInfo) => {
      await recordQaNetworkDiagnostic(page, use, testInfo)
    },
    { auto: true },
  ],
})

export { expect }
