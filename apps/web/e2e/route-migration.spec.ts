import { expect, test } from './fixtures/test'
import { goTo } from './fixtures/navigation'
import {
  mockAuthenticatedSession,
  mockEmptyLibrary,
  mockEmptyUsageStats,
  mockGenerationStream,
  mockGenres,
  mockGuestSession,
} from './fixtures/api-mocks'
import { generationProgress, jazzPreview } from './fixtures/playlists'

const ROUTES = [
  { path: '/create', heading: 'What are we fusing today?', former: '/app' },
  { path: '/create/mix', heading: 'What goes into your mix?', former: '/app/mix' },
  {
    path: '/create/discover',
    heading: 'Your recipe',
    former: '/app/discover',
  },
  {
    path: '/create/ai',
    heading: 'What do you want to hear?',
    former: '/app/ai',
  },
  { path: '/library', heading: 'Your Library', former: '/app/library' },
  { path: '/stats', heading: 'Your stats', former: '/app/stats' },
]

test.describe('App routes', () => {
  test.beforeEach(async ({ page }) => {
    await mockAuthenticatedSession(page)
    await mockGenres(page)
    await mockEmptyLibrary(page)
    await mockEmptyUsageStats(page)
  })

  for (const { path, heading, former } of ROUTES) {
    test(`${path} opens directly and survives a refresh`, async ({ page }) => {
      await page.goto(path)
      await expect(page.getByRole('heading', { name: heading }).first()).toBeVisible()

      await page.reload()

      await expect(page.getByRole('heading', { name: heading }).first()).toBeVisible()
      expect(new URL(page.url()).pathname).toBe(path)
    })

    test(`${former} lands on ${path} with its query string and fragment`, async ({
      page,
    }) => {
      await page.goto(`${former}?utm_source=bookmark#details`)

      await expect(page.getByRole('heading', { name: heading }).first()).toBeVisible()
      const url = new URL(page.url())
      expect(url.pathname + url.search + url.hash).toBe(
        `${path}?utm_source=bookmark#details`,
      )
    })
  }

  test('keeps the language requested on a former URL', async ({ page }) => {
    await page.goto('/app/mix?lang=es')

    await expect(page.locator('html')).toHaveAttribute('lang', 'es')
    expect(new URL(page.url()).pathname).toBe('/create/mix')
  })

  test('walks back and forward across Create and Library', async ({ page }) => {
    await page.goto('/create')
    await goTo(page, 'Mix')
    await expect(page).toHaveURL(/\/create\/mix$/)
    await goTo(page, 'Library')
    await expect(page).toHaveURL(/\/library$/)
    await expect(page.getByRole('heading', { name: 'Your Library' })).toBeVisible()
    await goTo(page, 'Stats')
    await expect(page).toHaveURL(/\/stats$/)
    await expect(page.getByRole('heading', { name: 'Your stats' })).toBeVisible()

    await page.goBack()
    await expect(page).toHaveURL(/\/library$/)
    await page.goBack()
    await expect(page).toHaveURL(/\/create\/mix$/)
    await expect(page.getByRole('heading', { name: 'What goes into your mix?' })).toBeVisible()
    await page.goBack()
    await expect(page).toHaveURL(/\/create$/)

    await page.goForward()
    await expect(page).toHaveURL(/\/create\/mix$/)
    await page.goForward()
    await expect(page).toHaveURL(/\/library$/)
    await expect(page.getByRole('heading', { name: 'Your Library' })).toBeVisible()
  })

  test('a former URL does not leave an entry that traps Back', async ({ page }) => {
    await page.goto('/privacy')
    await page.goto('/app/mix')
    await expect(page).toHaveURL(/\/create\/mix$/)

    await page.goBack()

    await expect(page).toHaveURL(/\/privacy$/)
  })

  test('keeps a finished preview through Stats and browser history', async ({ page }) => {
    const generation = mockGenerationStream(page, '**/api/previews/mix', [
      generationProgress,
      { type: 'result', playlist: jazzPreview() },
    ])
    const preview = page.getByRole('heading', { name: 'Melofuse · Mix · Jazz' })

    await page.goto('/create/mix')
    await page
      .getByRole('group', { name: 'Artists or genres' })
      .getByText('Genres', { exact: true })
      .click()
    await page.getByRole('button', { name: /Jazz/ }).click()
    await page.getByRole('button', { name: 'Create Fuselist' }).click()
    await expect(page.getByText('Melofusing your songs')).toBeVisible()
    generation.release()
    await expect(preview).toBeVisible()

    await goTo(page, 'Stats')
    await expect(page).toHaveURL(/\/stats$/)
    await page.goBack()
    await page.goBack()
    await expect(page).toHaveURL(/\/create\/mix$/)
    await expect(preview).toBeVisible()
  })
})

const POST_LOGIN_LANDINGS = [
  { landing: '/create', api: 'the current API' },
  { landing: '/app', api: 'an API rolled back to the former path' },
]

for (const { landing, api } of POST_LOGIN_LANDINGS) {
  test.describe(`OAuth callback from ${api}`, () => {
    test.beforeEach(async ({ page }) => {
      await mockAuthenticatedSession(page)
      await mockGenres(page)
      await mockEmptyLibrary(page)
    })

    test(`${landing} lands on the app home`, async ({ page }) => {
      await page.goto(landing)

      await expect(
        page.getByRole('heading', { name: 'What are we fusing today?' }),
      ).toBeVisible()
      await expect(page).toHaveURL(/\/create$/)
    })

    for (const target of ['/create/mix', '/create/discover', '/create/ai']) {
      test(`${landing} returns to ${target} when the login started there`, async ({
        page,
      }) => {
        await page.goto('/privacy')
        await page.evaluate(
          (value) =>
            window.sessionStorage.setItem(
              'melofuse.appReturnTo',
              JSON.stringify({ target: value, markedAt: Date.now() }),
            ),
          target,
        )

        await page.goto(landing)

        await expect.poll(() => new URL(page.url()).pathname).toBe(target)
      })
    }
  })
}

test.describe('Spotify-only routes in Guest Mode', () => {
  for (const [path, notice] of [
    ['/library', 'Connect Spotify to use your Library.'],
    ['/stats', 'Connect Spotify to see your stats.'],
    ['/app/library', 'Connect Spotify to use your Library.'],
    ['/app/stats', 'Connect Spotify to see your stats.'],
  ] as const) {
    test(`${path} lands on /create with the notice`, async ({ page }) => {
      await mockGuestSession(page)
      await page.goto(path)

      await expect(page.getByText(notice)).toBeVisible()
      await expect(page).toHaveURL(/\/create$/)
    })
  }
})
