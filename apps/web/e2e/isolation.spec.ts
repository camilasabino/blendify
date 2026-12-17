import type { Page } from '@playwright/test'
import { mockGuestSession } from './fixtures/api-mocks'
import { expect, test } from './fixtures/test'
import { API_ORIGIN } from './isolation/origins'

const PAGE_WITHOUT_APP_CODE = '/robots.txt'

function send(page: Page, url: string, method = 'GET'): Promise<string> {
  return page.evaluate(
    async (request) => {
      try {
        await fetch(request.url, { method: request.method, mode: 'no-cors' })
        return 'answered'
      } catch {
        return 'failed'
      }
    },
    { url, method },
  )
}

test.describe('Test environment isolation', () => {
  test('the app under test calls an API origin that nothing serves', async ({ page }) => {
    await mockGuestSession(page)

    const [request] = await Promise.all([
      page.waitForRequest((candidate) => candidate.url().endsWith('/api/auth/me')),
      page.goto('/create'),
    ])

    expect(new URL(request.url()).origin).toBe(API_ORIGIN)
  })

  test('an unmocked API request is blocked and reported with its method and path', async ({
    page,
    networkGuard,
  }) => {
    await page.goto(PAGE_WITHOUT_APP_CODE)

    expect(await send(page, `${API_ORIGIN}/api/unmocked?code=secret`)).toBe('failed')
    expect(await send(page, `${API_ORIGIN}/api/unmocked`, 'POST')).toBe('failed')

    expect(() => networkGuard.assertNothingBlocked()).toThrowError(
      [
        'Blocked requests that no mock handles:',
        '  GET /api/unmocked',
        '  POST /api/unmocked',
        'Mock them with page.route() in the test or in e2e/fixtures/.',
      ].join('\n'),
    )
  })

  test('an unmocked request fails the test that made it', async ({ page }) => {
    test.fail()
    await page.goto(PAGE_WITHOUT_APP_CODE)

    await send(page, `${API_ORIGIN}/api/unmocked`)
  })

  test('a mocked API request is answered and not reported', async ({ page, networkGuard }) => {
    await page.route('**/api/mocked', (route) => route.fulfill({ body: 'ok' }))
    await page.goto(PAGE_WITHOUT_APP_CODE)

    expect(await send(page, `${API_ORIGIN}/api/mocked`)).toBe('answered')

    expect(networkGuard.takeBlocked()).toEqual([])
  })

  test('an API path on the app origin is not served by the dev server', async ({
    page,
    baseURL,
    networkGuard,
  }) => {
    await page.goto(PAGE_WITHOUT_APP_CODE)

    expect(await send(page, `${baseURL}/api/unmocked`)).toBe('failed')

    expect(networkGuard.takeBlocked()).toEqual([`GET ${baseURL}/api/unmocked`])
  })

  for (const url of [
    'http://127.0.0.1:3000/api/auth/me',
    'http://localhost:3000/api/auth/me',
    'http://127.0.0.1:5173/',
    'http://localhost:5173/',
    'http://127.0.0.1:8000/',
    'https://api.spotify.com/v1/me',
    'https://accounts.spotify.com/authorize',
    'https://i.scdn.co/image/probe',
    'https://ws.audioscrobbler.com/2.0/',
    'https://lastfm.freetls.fastly.net/i/u/probe.png',
    'https://soundiiz.com/go/import-playlist/probe',
  ]) {
    test(`blocks ${url}`, async ({ page, networkGuard }) => {
      await page.goto(PAGE_WITHOUT_APP_CODE)

      expect(await send(page, url)).toBe('failed')

      expect(networkGuard.takeBlocked()).toEqual([`GET ${url}`])
    })
  }

  test('blocks navigations from a second page in the same context', async ({
    context,
    networkGuard,
  }) => {
    const second = await context.newPage()

    await expect(second.goto('https://open.spotify.com/playlist/probe')).rejects.toThrow(
      /ERR_BLOCKED_BY_CLIENT/,
    )

    expect(networkGuard.takeBlocked()).toEqual(['GET https://open.spotify.com/playlist/probe'])
  })

  test('blocks WebSockets to any other server', async ({ page, networkGuard }) => {
    await page.goto(PAGE_WITHOUT_APP_CODE)

    await page.evaluate(
      () =>
        new Promise<void>((resolve) => {
          const socket = new WebSocket('ws://127.0.0.1:3000/socket')
          socket.addEventListener('close', () => resolve())
        }),
    )

    expect(networkGuard.takeBlocked()).toEqual(['WEBSOCKET ws://127.0.0.1:3000/socket'])
  })
})
