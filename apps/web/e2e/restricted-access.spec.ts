import { expect, test } from './fixtures/test'
import { mockRestrictedSession, testUser } from './fixtures/api-mocks'

const RESTRICTED_TITLE = 'Creating playlists requires authorized Spotify access'

test.describe('Restricted Spotify access', () => {
  test('keeps the landing entry and explains access', async ({ page }) => {
    await mockRestrictedSession(page)
    await page.goto('/?lang=en')

    await expect(
      page.getByRole('heading', {
        level: 1,
        name: 'Fuse the music you love into new playlists.',
      }),
    ).toBeVisible()
    await expect(
      page.getByText('Creating playlists currently requires'),
    ).toBeVisible()
    await expect(
      page.getByRole('link', { name: 'Continue without Spotify' }),
    ).toHaveCount(0)

    await page.getByRole('link', { name: 'Learn more' }).click()
    await expect(page).toHaveURL(/\/spotify-access$/)
    await expect(
      page.getByRole('link', { name: 'Continue in Melofuse' }),
    ).toBeVisible()
  })

  test('answers generation deep links without calling the catalog', async ({
    page,
  }) => {
    const apiCalls: string[] = []
    page.on('request', (request) => {
      const { pathname } = new URL(request.url())
      if (pathname.startsWith('/api/')) {
        apiCalls.push(pathname)
      }
    })
    await mockRestrictedSession(page)

    for (const route of ['/create/mix', '/create/discover', '/create/ai']) {
      await page.goto(`${route}?lang=en`)
      await expect(
        page.getByRole('heading', { level: 1, name: RESTRICTED_TITLE }),
      ).toBeVisible()
      await expect(page.locator('form')).toHaveCount(0)
    }
    expect(new Set(apiCalls)).toEqual(new Set(['/api/auth/me']))
  })

  test('starts Spotify login from the restricted screen', async ({ page }) => {
    await mockRestrictedSession(page)
    await page.route('**/api/auth/spotify', (route) =>
      route.fulfill({ contentType: 'text/html', body: 'mocked login' }),
    )
    await page.goto('/create/mix?lang=en')

    await page
      .getByRole('main')
      .getByRole('button', { name: 'Connect Spotify' })
      .click()

    await expect(page).toHaveURL(/\/api\/auth\/spotify$/)
  })

  test('keeps account actions for a signed-in unauthorized account', async ({
    page,
  }) => {
    await mockRestrictedSession(page, testUser)
    await page.goto('/library?lang=en')

    await expect(
      page.getByRole('heading', { level: 1, name: RESTRICTED_TITLE }),
    ).toBeVisible()
    await page.getByRole('button', { name: /Camila/ }).click()
    await expect(page.getByRole('menuitem', { name: 'Log out' })).toBeVisible()
    await expect(
      page.getByRole('menuitem', { name: 'Disconnect Spotify' }),
    ).toBeVisible()
  })
})
