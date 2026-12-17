import type { BrowserContext } from '@playwright/test'
import { API_ORIGIN } from './origins'

export class NetworkGuard {
  private blocked: string[] = []
  private readonly appOrigin: URL

  constructor(appOrigin: string | undefined) {
    if (!appOrigin) {
      throw new Error(
        'No app origin: run E2E tests through playwright.config.ts or playwright.visual.config.ts, ' +
          'which start the web server under test.',
      )
    }
    this.appOrigin = new URL(appOrigin)
  }

  // Must run before any other route is registered: Playwright tries the most recent
  // route first, so this one only sees what no mock or stub handled.
  async install(context: BrowserContext): Promise<void> {
    await context.route(
      (url) => !this.servesApp(url),
      (route) => {
        const request = route.request()
        this.blocked.push(describeRequest(request.method(), new URL(request.url())))
        return route.abort('blockedbyclient')
      },
    )
    await context.routeWebSocket(
      (url) => url.host !== this.appOrigin.host,
      (socket) => {
        this.blocked.push(describeRequest('WEBSOCKET', new URL(socket.url())))
        return socket.close()
      },
    )
  }

  takeBlocked(): string[] {
    const blocked = this.blocked
    this.blocked = []
    return blocked
  }

  assertNothingBlocked(): void {
    const blocked = this.takeBlocked()
    if (blocked.length === 0) {
      return
    }

    throw new Error(
      [
        'Blocked requests that no mock handles:',
        ...blocked.map((request) => `  ${request}`),
        'Mock them with page.route() in the test or in e2e/fixtures/.',
      ].join('\n'),
    )
  }

  private servesApp(url: URL): boolean {
    return url.origin === this.appOrigin.origin && !url.pathname.startsWith('/api/')
  }
}

function describeRequest(method: string, url: URL): string {
  // Query strings stay out of the report: they can carry OAuth codes and state.
  if (url.origin === API_ORIGIN) {
    return `${method} ${url.pathname}`
  }
  return `${method} ${url.protocol}//${url.host}${url.pathname}`
}
