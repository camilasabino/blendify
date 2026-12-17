import { expect, test } from './fixtures/test'
import { mockAuthenticatedSession, mockRecipeArtwork } from './fixtures/api-mocks'

const TINY_JPEG = Buffer.from(
  '/9j/4AAQSkZJRgABAQAAAQABAAD/2wBDABALDA4MChAODQ4SERATGCgaGBYWGDEjJR0oOjM9PDkzODdASFxOQERXRTc4UG1RV19iZ2hnPk1xeXBkeFxlZ2P/2wBDARESEhgVGC8aGi9jQjhCY2NjY2NjY2NjY2NjY2NjY2NjY2NjY2NjY2NjY2NjY2NjY2NjY2NjY2NjY2NjY2NjY2P/wAARCAABAAEDASIAAhEBAxEB/8QAFQABAQAAAAAAAAAAAAAAAAAAAAb/xAAUEAEAAAAAAAAAAAAAAAAAAAAA/8QAFQEBAQAAAAAAAAAAAAAAAAAAAAX/xAAUEQEAAAAAAAAAAAAAAAAAAAAA/9oADAMBAAIRAxEAPwCwAA//2Q==',
  'base64',
)

const createdAt = '2026-09-25T12:00:00.000Z'

function creation(
  id: string,
  name: string,
  kind: 'artist_mix' | 'genre_mix' | 'discover_artist' | 'discover_track',
  state: 'available' | 'absent' | 'not_found' | 'unknown',
  hasCover: boolean,
) {
  return {
    id,
    name,
    kind,
    seedCount: 1,
    trackCount: kind === 'genre_mix' ? 40 : 12,
    totalDurationMs: 2_400_000,
    hasCover,
    createdAt,
    publication: {
      state,
      spotifyUrl:
        state === 'available' || state === 'unknown'
          ? `https://open.spotify.com/playlist/${id}`
          : null,
      checkedAt: state === 'unknown' ? null : createdAt,
    },
  }
}

const library = [
  creation('mix-1', 'Evening room', 'artist_mix', 'available', true),
  creation('genre-1', 'Late jazz', 'genre_mix', 'absent', false),
  creation('discover-1', 'From one voice', 'discover_artist', 'not_found', true),
  creation('track-1', 'A song outward', 'discover_track', 'unknown', false),
]

const trackRecipe = {
  ...library[3],
  description: '',
  generation: {
    version: 2,
    kind: 'discover_track',
    targetTrackCount: 30,
    seed: {
      id: 'track-9',
      name: 'Blue in Green',
      artistId: 'artist-9',
      artistName: 'Bill Evans',
    },
    filters: {
      region: null,
      femaleVocals: false,
      releaseRange: null,
      excludeLive: false,
    },
    popularity: 'balanced',
    orderMode: 'random',
    exclusions: {
      artists: ['House Band'],
      tracks: [{ title: 'Alternate Take', artist: 'Bill Evans' }],
    },
    targetDurationMinutes: 40,
  },
}

test.describe('Library experience', () => {
  test.beforeEach(async ({ page }) => {
    await mockAuthenticatedSession(page)
    await mockRecipeArtwork(page)
    await page.route(/\/api\/playlists(\?.*)?$/, (route) =>
      route.fulfill({
        json: { playlists: library, total: library.length, limit: 10, offset: 0 },
      }),
    )
    await page.route('**/api/playlists/track-1', (route) =>
      route.fulfill({ json: trackRecipe }),
    )
    await page.route('**/api/playlists/*/cover', (route) => {
      if (route.request().url().includes('discover-1')) {
        return route.fulfill({ status: 404 })
      }
      return route.fulfill({
        status: 200,
        contentType: 'image/jpeg',
        body: TINY_JPEG,
      })
    })
  })

  test('shows saved creations, a local recipe, and reuse without calling providers', async ({
    page,
  }) => {
    const requests: string[] = []
    page.on('request', (request) => {
      requests.push(`${request.method()} ${request.url()}`)
    })

    await page.goto('/library')
    const pageHeader = page
      .locator('#main-content header')
      .filter({ has: page.getByRole('heading', { level: 1, name: 'Your Library' }) })
    await expect(pageHeader).toBeVisible()
    await expect(pageHeader.locator('p').first()).toHaveText(/keeps the recipe behind a playlist you saved/)
    await expect(page.getByRole('heading', { name: 'Evening room' })).toBeVisible()
    await expect(page.getByText('Not in your Spotify library')).toBeVisible()
    await expect(page.getByText('Not reachable on Spotify')).toBeVisible()
    await expect(page.getByText('Availability not verified')).toBeVisible()
    await expect(page.getByText('Checked Sep 25').first()).toBeVisible()
    const row = page.getByRole('listitem').filter({ hasText: 'A song outward' })
    await row.getByRole('button', { name: 'View recipe for A song outward' }).click()
    await expect(page.getByText('Blue in Green — Bill Evans')).toBeVisible()
    await expect(page.getByText('30 songs')).toBeVisible()
    await expect(page.getByText('40 min').first()).toBeVisible()
    await expect(
      page.getByText('House Band · Alternate Take — Bill Evans'),
    ).toBeVisible()
    await row.getByRole('link', { name: 'Reuse recipe for A song outward' }).click()
    await expect(page).toHaveURL(/\/create\/discover\?reuse=track-1/)
    await expect(page.getByRole('button', { name: 'Create Fuselist' })).toBeVisible()

    const providerCalls = requests.filter((url) =>
      /spotify\.com|last\.fm|api\.spotify|\/api\/ai|generativelanguage|openai/i.test(url),
    )
    expect(providerCalls).toEqual([])
    expect(requests.some((url) => url.includes('/api/previews'))).toBe(false)
  })

  test('explains a partial availability check and a mixed selection', async ({ page }) => {
    await page.route('**/api/playlists/availability', (route) =>
      route.fulfill({
        json: {
          completed: true,
          checkedCount: 2,
          availableCount: 1,
          absentCount: 1,
          notFoundCount: 0,
          unchangedCount: 2,
          error: { category: 'forbidden' },
        },
      }),
    )
    await page.goto('/library')
    await page.getByRole('button', { name: 'Check availability' }).click()
    const status = page.locator('p[role="status"]')
    await expect(status).toContainText('Some publications couldn’t be confirmed')
    await expect(status).toContainText('2 kept their previous status')
    await expect(status).not.toHaveText(/^Checked\./)

    await page.getByRole('button', { name: 'Select' }).click()
    await page.getByRole('button', { name: 'Select Evening room' }).click()
    await page.getByRole('button', { name: 'Select Late jazz' }).click()
    await expect(page.getByText(/1 of 2 can be removed from Spotify/)).toBeVisible()
    await expect(
      page.getByRole('button', { name: 'Remove 1 from Spotify' }),
    ).toBeVisible()
  })

  test('shows the empty library without a redundant eyebrow', async ({ page }) => {
    await page.unroute(/\/api\/playlists(\?.*)?$/)
    await page.route(/\/api\/playlists(\?.*)?$/, (route) =>
      route.fulfill({
        json: { playlists: [], total: 0, limit: 10, offset: 0 },
      }),
    )
    await page.goto('/library')
    await expect(page.getByRole('heading', { name: 'No Melofusions yet' })).toBeVisible()
    await expect(page.getByRole('link', { name: 'Start mixing' })).toBeVisible()
    await expect(page.getByRole('button', { name: 'Check availability' })).toHaveCount(0)
  })
})

test.describe('Home still reads saved creations locally', () => {
  test('shows original titles without a Spotify request', async ({ page }) => {
    await mockAuthenticatedSession(page)
    const requests: string[] = []
    page.on('request', (request) => requests.push(request.url()))
    await page.route(/\/api\/playlists(\?.*)?$/, (route) =>
      route.fulfill({
        json: { playlists: library, total: library.length, limit: 3, offset: 0 },
      }),
    )
    await page.route('**/api/playlists/*/cover', (route) =>
      route.fulfill({ status: 200, contentType: 'image/jpeg', body: TINY_JPEG }),
    )
    await page.goto('/create')
    await expect(page.getByRole('region', { name: 'Recently saved' })).toBeVisible()
    await expect(page.getByText('Evening room')).toBeVisible()
    await expect(page.getByText('Late jazz')).toBeVisible()
    expect(requests.some((url) => /spotify\.com|api\.spotify/i.test(url))).toBe(false)
  })
})

test.describe('Library at 320 px', () => {
  test.use({ viewport: { width: 320, height: 720 } })

  test('keeps the list inside the viewport', async ({ page }) => {
    await mockAuthenticatedSession(page)
    await page.route(/\/api\/playlists(\?.*)?$/, (route) =>
      route.fulfill({
        json: { playlists: library, total: library.length, limit: 10, offset: 0 },
      }),
    )
    await page.route('**/api/playlists/*/cover', (route) => route.fulfill({ status: 404 }))
    await page.goto('/library')
    await expect(page.getByRole('heading', { name: 'Evening room' })).toBeVisible()
    const overflow = await page.evaluate(
      () => document.documentElement.scrollWidth - document.documentElement.clientWidth,
    )
    expect(overflow).toBeLessThanOrEqual(1)
  })
})
