import { redactQaUrl } from './fixtures/qa-redaction'
import { expect, test } from './fixtures/test'
import { goTo } from './fixtures/navigation'
import { mockGuestSession } from './fixtures/api-mocks'

test.describe('Guest bootstrap and shell', () => {
  test.beforeEach(async ({ page }) => {
    await mockGuestSession(page)
  })

  test('enters the app home from the landing page', async ({ page }) => {
    await page.goto('/')

    await page
      .getByRole('link', { name: 'Continue without Spotify' })
      .click()

    await expect(page).toHaveURL(/\/create$/)
    await expect(
      page.getByRole('heading', {
        level: 1,
        name: 'What are we fusing today?',
      }),
    ).toBeVisible()
    const actions = page.getByRole('list', { name: 'Ways to create' })
    await expect(actions.getByRole('link')).toHaveCount(3)
    await expect(page.getByRole('link', { name: 'Library' })).toHaveCount(0)
  })

  test('loads as Guest with Guest-only navigation', async ({ page }) => {
    await page.goto('/create/mix')

    await expect(
      page.getByRole('heading', { name: 'What goes into your mix?' }),
    ).toBeVisible()

    const mainNav = page.getByRole('navigation', { name: 'Main menu' }).first()
    await expect(mainNav.getByRole('link')).toHaveText(['Create'])
    await expect(mainNav.getByRole('link', { name: 'Create' })).toHaveAttribute(
      'aria-current',
      'true',
    )
    await expect(
      page
        .getByRole('navigation', { name: 'Create sections' })
        .getByRole('link'),
    ).toHaveText(['Mix', 'Discover', 'Create with AI'])
    await expect(page.getByRole('link', { name: 'Library' })).toHaveCount(0)
    await expect(page.getByRole('link', { name: 'Stats' })).toHaveCount(0)

    await expect(
      page.getByRole('button', { name: 'Connect Spotify' }),
    ).toBeVisible()
    await expect(
      page.getByRole('button', { name: /Account menu/ }),
    ).toHaveCount(0)
  })

  test('starts a pushed page at the top and restores the scroll position on back', async ({
    page,
  }) => {
    await page.goto('/create/mix')
    await expect(
      page.getByRole('heading', { name: 'What goes into your mix?' }),
    ).toBeVisible()
    const discoverLink = page
      .getByRole('navigation', { name: 'Create sections' })
      .getByRole('link', { name: 'Discover', exact: true })
    await discoverLink.evaluate((link) =>
      window.scrollTo(0, link.getBoundingClientRect().top / 2),
    )
    await expect
      .poll(() => page.evaluate(() => window.scrollY))
      .toBeGreaterThan(0)
    await expect(discoverLink).toBeInViewport({ ratio: 0.9 })
    const mixScroll = await page.evaluate(() => window.scrollY)

    await goTo(page, 'Discover')

    await expect(page).toHaveURL(/\/create\/discover$/)
    await expect(
      page.getByRole('heading', { name: 'Start with a song or artist you love' }),
    ).toBeVisible()
    expect(await page.evaluate(() => window.scrollY)).toBe(0)
    await expect(page.getByRole('main')).toBeFocused()

    await page.goBack()

    await expect(
      page.getByRole('heading', { name: 'What goes into your mix?' }),
    ).toBeVisible()
    await expect
      .poll(() => page.evaluate(() => window.scrollY))
      .toBe(mixScroll)
  })

  test('sends a direct visit to a protected route back to the app home with a Spotify notice', async ({
    page,
  }) => {
    await page.goto('/library')

    await expect(
      page.getByRole('heading', { name: 'What are we fusing today?' }),
    ).toBeVisible()
    await expect(page).toHaveURL(/\/create$/)

    const notice = page
      .getByRole('status')
      .filter({ hasText: 'Connect Spotify to use your Library.' })
    await expect(notice).toBeVisible()
    await expect(
      notice.getByRole('button', { name: 'Connect Spotify' }),
    ).toBeVisible()
  })
})

test.describe('Spotify connection failure feedback', () => {
  test.beforeEach(async ({ page }) => {
    await mockGuestSession(page)
  })

  test('explains a restricted account and continues without Spotify', async ({
    page,
  }) => {
    const spotifyLogin: string[] = []
    page.on('request', (request) => {
      if (request.url().includes('/api/auth/spotify')) {
        spotifyLogin.push(redactQaUrl(request.url()))
      }
    })
    await page.goto('/?auth_error=access_restricted')

    const notice = page.getByRole('status')
    await expect(notice).toContainText('isn’t enabled to connect with Melofuse')
    await expect(notice.getByRole('button', { name: 'Connect Spotify' })).toHaveCount(
      0,
    )
    await expect(
      notice.getByRole('link', { name: 'More information' }),
    ).toBeVisible()
    await expect(
      page.getByRole('link', { name: 'Continue without Spotify' }),
    ).toHaveAttribute('href', '/create')
    await expect(page).toHaveURL(/\/$/)

    await notice.getByRole('link', { name: 'More information' }).click()

    await expect(page).toHaveURL(/\/spotify-access$/)
    await expect(
      page.getByRole('heading', { level: 1, name: 'Spotify access' }),
    ).toBeVisible()
    await expect(page).toHaveTitle('Spotify access · Melofuse')
    await expect(page.getByRole('button', { name: 'Connect Spotify' })).toHaveCount(
      0,
    )
    expect(spotifyLogin).toEqual([])

    await page.getByRole('link', { name: 'Continue in Melofuse' }).click()

    await expect(page).toHaveURL(/\/create$/)
    await expect(
      page.getByRole('heading', { name: 'What are we fusing today?' }),
    ).toBeVisible()
  })

  test('keeps the restricted explanation usable on a phone', async ({ page }) => {
    await page.setViewportSize({ width: 390, height: 844 })
    await page.goto('/?auth_error=access_restricted')

    const notice = page.getByRole('status')
    const details = notice.getByRole('link', { name: 'More information' })
    await expect(details).toBeVisible()
    await expect(details).toBeInViewport()
    await expect(page).toHaveURL(/\/$/)
    await notice.getByRole('button', { name: 'Dismiss' }).click()
    await expect(notice).toHaveCount(0)

    await page.reload()
    await expect(page).toHaveURL(/\/$/)
    await expect(page.getByRole('status')).toHaveCount(0)

    await page.goto('/spotify-access')
    await expect(
      page.getByRole('heading', { level: 1, name: 'Spotify access' }),
    ).toBeInViewport()
    const continueInMelofuse = page.getByRole('link', {
      name: 'Continue in Melofuse',
    })
    await continueInMelofuse.scrollIntoViewIfNeeded()
    await expect(continueInMelofuse).toBeInViewport()
  })
})
