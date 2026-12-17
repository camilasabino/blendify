import type { Page } from '@playwright/test'
import { expect, test } from './fixtures/test'
import { goTo } from './fixtures/navigation'
import {
  mockAuthenticatedSession,
  mockEmptyLibrary,
  mockEmptyUsageStats,
  mockGenres,
} from './fixtures/api-mocks'

const LIBRARY_MODULE = '**/src/pages/library-page.tsx**'
const SESSION_PROBE_RETRY_BUDGET_MS = 15_000
const NEW_VERSION = 'There’s a new version of Melofuse'

const REMOVED_ASSET_BODY = '<!doctype html><title>Melofuse</title><div id="root"></div>'

async function removeLibraryModule(page: Page, options: { until?: 'reload' } = {}) {
  let requests = 0
  await page.route(LIBRARY_MODULE, (route) => {
    requests += 1
    if (options.until === 'reload' && requests > 1) {
      return route.continue()
    }
    return route.fulfill({
      status: 404,
      contentType: 'text/html',
      body: REMOVED_ASSET_BODY,
    })
  })
  return () => requests
}

function documentRequests(page: Page, pathname: string): () => number {
  let count = 0
  page.on('request', (request) => {
    if (
      request.resourceType() === 'document' &&
      new URL(request.url()).pathname === pathname
    ) {
      count += 1
    }
  })
  return () => count
}

test.describe('a tab opened before a deploy', () => {
  test.beforeEach(async ({ page }) => {
    await mockAuthenticatedSession(page)
    await mockGenres(page)
    await mockEmptyLibrary(page)
    await mockEmptyUsageStats(page)
  })

  test('reloads once into the new version and lands on the page it asked for', async ({
    page,
  }) => {
    await page.goto('/create')
    await expect(
      page.getByRole('heading', { name: 'What are we fusing today?' }),
    ).toBeVisible()
    const moduleRequests = await removeLibraryModule(page, { until: 'reload' })
    const libraryDocuments = documentRequests(page, '/library')

    await goTo(page, 'Library')

    await expect(page.getByRole('heading', { name: 'Your Library' })).toBeVisible()
    expect(new URL(page.url()).pathname).toBe('/library')
    expect(libraryDocuments()).toBe(1)
    expect(moduleRequests()).toBe(2)
    await expect(page.getByText(/Unexpected Application Error/)).toHaveCount(0)
  })

  test('stops after one reload when the new version cannot be loaded either', async ({
    page,
  }) => {
    await page.goto('/create')
    await expect(
      page.getByRole('heading', { name: 'What are we fusing today?' }),
    ).toBeVisible()
    await removeLibraryModule(page)
    const libraryDocuments = documentRequests(page, '/library')

    await goTo(page, 'Library')

    await expect(page.getByRole('heading', { name: NEW_VERSION })).toBeVisible()
    await expect(page.getByRole('button', { name: 'Reload page' })).toBeVisible()
    await expect(page.getByRole('link', { name: 'Back to Create' })).toBeVisible()
    expect(libraryDocuments()).toBe(1)
    expect(
      await page.evaluate(() => sessionStorage.getItem('melofuse.versionReloadAt')),
    ).not.toBeNull()
    await expect(page.locator('body')).not.toContainText(
      /Unexpected Application Error|dynamically imported|library-page/,
    )

    await page.getByRole('link', { name: 'Back to Create' }).click()
    await expect(
      page.getByRole('heading', { name: 'What are we fusing today?' }),
    ).toBeVisible()
    expect(libraryDocuments()).toBe(1)
  })

  test('opens a stale page directly without ever showing a technical screen', async ({
    page,
  }) => {
    await removeLibraryModule(page, { until: 'reload' })

    await page.goto('/library')

    await expect(page.getByRole('heading', { name: 'Your Library' })).toBeVisible()
    await expect(page.locator('body')).not.toContainText(/Unexpected Application Error/)
  })
})

test.describe('a tab with unsaved changes opened before a deploy', () => {
  test.beforeEach(async ({ page }) => {
    await mockAuthenticatedSession(page)
    await mockGenres(page)
    await mockEmptyLibrary(page)
    await mockEmptyUsageStats(page)
    await page.goto('/create/discover')
    await expect(page.getByRole('heading', { name: 'Your recipe' })).toBeVisible()
    await page.getByRole('radio', { name: /Deep cuts/ }).check({ force: true })
  })

  test('keeps the form on screen instead of replacing it with an update screen', async ({
    page,
  }) => {
    await removeLibraryModule(page)
    const libraryDocuments = documentRequests(page, '/library')

    await goTo(page, 'Library')

    await expect(
      page.getByRole('heading', { name: 'We couldn’t open that page' }),
    ).toBeVisible()
    await page.getByRole('button', { name: 'Stay on this page' }).click()
    await expect(page.getByRole('radio', { name: /Deep cuts/ })).toBeChecked()
    expect(new URL(page.url()).pathname).toBe('/create/discover')
    expect(libraryDocuments()).toBe(0)
  })

  test('updates into the page the user asked for once they choose to leave', async ({
    page,
  }) => {
    await removeLibraryModule(page, { until: 'reload' })

    await goTo(page, 'Library')
    await page.getByRole('button', { name: 'Leave anyway' }).click()

    await expect(page.getByRole('heading', { name: 'Your Library' })).toBeVisible()
    expect(new URL(page.url()).pathname).toBe('/library')
  })
})

test.describe('a slow first load', () => {
  test('replaces the boot fallback once the app finally mounts', async ({ page }) => {
    await mockAuthenticatedSession(page)
    await mockGenres(page)
    await mockEmptyLibrary(page)
    await page.clock.install()
    let release: () => void = () => {}
    const held = new Promise<void>((resolve) => {
      release = resolve
    })
    await page.route('**/src/main.tsx*', async (route) => {
      await held
      await route.continue()
    })

    await page.goto('/create', { waitUntil: 'commit' })
    await page.clock.fastForward(11_000)
    await expect(page.getByRole('alert')).toContainText('We couldn’t show this page')

    release()

    await expect(
      page.getByRole('heading', { name: 'What are we fusing today?' }),
    ).toBeVisible()
    await expect(page.getByRole('alert')).toHaveCount(0)
    await expect(page.getByRole('button', { name: 'Reload page' })).toHaveCount(0)
  })
})

test.describe('API temporarily unavailable', () => {
  test('says it cannot connect, then recovers once the API answers', async ({ page }) => {
    await mockGenres(page)
    await mockEmptyLibrary(page)
    await page.route('**/api/auth/me', (route) =>
      route.fulfill({
        status: 502,
        contentType: 'text/html',
        body: '<html><body><h1>Application failed to respond</h1></body></html>',
      }),
    )

    await page.goto('/create')

    await expect(
      page.getByRole('heading', { name: 'We can’t connect right now' }),
    ).toBeVisible({ timeout: SESSION_PROBE_RETRY_BUDGET_MS })
    await expect(page.locator('body')).not.toContainText(
      /Application failed to respond|Accept the Terms of Use/,
    )

    await page.unroute('**/api/auth/me')
    await mockAuthenticatedSession(page)
    await page.getByRole('button', { name: 'Try again' }).click()

    await expect(
      page.getByRole('heading', { name: 'What are we fusing today?' }),
    ).toBeVisible()
  })
})
