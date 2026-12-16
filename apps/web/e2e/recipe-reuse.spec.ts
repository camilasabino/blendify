import { expect, test } from './fixtures/test'
import {
  mockAuthenticatedSession,
  mockGenerationStream,
  mockGenres,
} from './fixtures/api-mocks'
import { generationProgress, jazzPreview } from './fixtures/playlists'

const artistRecipe = {
  id: 'playlist-1',
  name: 'Evening mix',
  description: 'Saved earlier',
  kind: 'artist_mix',
  seedCount: 1,
  trackCount: 8,
  totalDurationMs: 1_800_000,
  hasCover: false,
  createdAt: '2026-09-25T12:00:00.000Z',
  publication: {
    state: 'absent',
    spotifyUrl: null,
    checkedAt: '2026-09-25T12:00:00.000Z',
  },
  generation: {
    version: 2,
    kind: 'artist_mix',
    tracksPerSeed: 8,
    seeds: [{ id: 'sade', name: 'Sade' }],
    filters: {
      region: null,
      femaleVocals: false,
      releaseRange: null,
      excludeLive: false,
    },
    popularity: 'balanced',
    orderMode: 'random',
    exclusions: { artists: [], tracks: [] },
    targetDurationMinutes: null,
  },
}

const discoverRecipe = {
  ...artistRecipe,
  id: 'playlist-2',
  kind: 'discover_artist',
  generation: {
    version: 2,
    kind: 'discover_artist',
    targetTrackCount: 20,
    seed: { id: 'sade', name: 'Sade' },
    filters: artistRecipe.generation.filters,
    popularity: 'balanced',
    orderMode: 'random',
    exclusions: { artists: [], tracks: [] },
    targetDurationMinutes: null,
  },
}

test.describe('Recipe reuse', () => {
  test.beforeEach(async ({ page }) => {
    await mockAuthenticatedSession(page)
    await mockGenres(page)
    await page.route('**/api/playlists/playlist-1', (route) =>
      route.fulfill({ json: artistRecipe }),
    )
    await page.route('**/api/playlists/playlist-2', (route) =>
      route.fulfill({ json: discoverRecipe }),
    )
    await page.route('**/api/catalog/artwork', (route) =>
      route.fulfill({ json: { artists: {}, tracks: {} } }),
    )
  })

  test('hydrates from the URL and generates only after an explicit request', async ({
    page,
  }) => {
    const posts: unknown[] = []
    page.on('request', (request) => {
      if (request.method() === 'POST' && request.url().includes('/api/previews/mix')) {
        posts.push(request.postDataJSON())
      }
    })
    const stream = mockGenerationStream(page, '**/api/previews/mix', [
      generationProgress,
      { type: 'result', playlist: jazzPreview() },
    ])

    await page.goto('/create/mix?reuse=playlist-1')

    await expect(page.getByText('Sade').first()).toBeVisible()
    await expect(
      page.getByText('These settings come from a saved recipe'),
    ).toBeVisible()
    expect(posts).toHaveLength(0)

    await page.getByRole('button', { name: 'Generate preview' }).click()
    await expect.poll(() => posts.length).toBe(1)
    expect(posts[0]).toMatchObject({
      kind: 'artist_mix',
      artistIds: ['sade'],
      tracksPerSeed: 8,
      exclusions: { artists: [], tracks: [] },
      targetDurationMinutes: null,
    })
    expect(posts[0]).not.toMatchObject({ name: 'Evening mix' })
    stream.release()
  })

  test('opens the Discover form when a Mix URL does not match the recipe kind', async ({
    page,
  }) => {
    await page.goto('/create/mix?reuse=playlist-2')

    await expect(page).toHaveURL(/\/create\/discover\?reuse=playlist-2/)
    await expect(page.getByText('Sade').first()).toBeVisible()
    await expect(page.getByRole('button', { name: 'Generate preview' })).toBeVisible()
  })
})
