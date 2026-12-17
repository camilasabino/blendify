import type { Page } from '@playwright/test'
import { expect, test } from './fixtures/test'
import { goTo } from './fixtures/navigation'
import {
  mockAuthenticatedSession,
  mockEmptyLibrary,
  mockGenerationStream,
  mockGenres,
  mockGuestSession,
} from './fixtures/api-mocks'
import {
  AI_REVIEW_ACCESS_KEY,
  AI_REVIEW_PROMPT,
  AI_REVIEW_SESSION_ID,
  generatedState,
} from './fixtures/ai-sessions'
import {
  generationProgress,
  guestJazzPlaylist,
  jazzPreview,
  PREVIEW_ID,
  previewState,
  publishedDestination,
} from './fixtures/playlists'

const START = new Date('2030-01-01T12:00:00.000Z')
const MINUTE_MS = 60_000

function minutesFromStart(minutes: number): string {
  return new Date(START.getTime() + minutes * MINUTE_MS).toISOString()
}

function gate() {
  let open: () => void = () => undefined
  const opened = new Promise<void>((resolve) => {
    open = resolve
  })
  return { opened, open }
}

async function generateJazz(
  page: Page,
  url: string,
  playlist: unknown,
  submitLabel: string | RegExp,
) {
  const stream = mockGenerationStream(page, url, [
    generationProgress,
    { type: 'result', playlist },
  ])
  stream.release()
  await page.goto('/create/mix')
  await page
    .getByRole('group', { name: 'Artists or genres' })
    .getByText('Genres', { exact: true })
    .click()
  await page.getByRole('button', { name: /Jazz/ }).click()
  await page.getByRole('button', { name: submitLabel }).click()
}

test.describe('Spotify Mode preview expiry', () => {
  const expiresAt = minutesFromStart(30)

  test.beforeEach(async ({ page }) => {
    await page.clock.install({ time: START })
    await mockAuthenticatedSession(page)
    await mockGenres(page)
    await mockEmptyLibrary(page)
    await page.route(`**/api/previews/${PREVIEW_ID}`, (route) =>
      route.fulfill({ json: previewState(null, { expiresAt }) }),
    )
  })

  async function generatePreview(page: Page) {
    await generateJazz(
      page,
      '**/api/previews/mix',
      jazzPreview({ expiresAt }),
      'Create Fuselist',
    )
    await expect(page.getByText('Fuselist · not saved yet')).toBeVisible()
  }

  test('counts down in minutes and becomes prominent in the last five', async ({
    page,
  }) => {
    await generatePreview(page)
    await expect(page.getByText('Expires in 30 min')).not.toHaveAttribute(
      'data-expiring-soon',
      /.*/,
    )

    await page.clock.fastForward('25:00')

    await expect(page.getByText('Expires in 5 min')).toHaveAttribute(
      'data-expiring-soon',
      'true',
    )
  })

  test('switches to the existing expired state at expiresAt', async ({ page }) => {
    await generatePreview(page)

    await page.clock.fastForward('30:00')

    await expect(
      page.getByRole('heading', { name: 'This Fuselist expired' }),
    ).toBeVisible()
    await expect(page.getByText(/^Expires in/)).toHaveCount(0)
  })

  test('expires on return to the tab when the clock jumped past expiresAt', async ({
    page,
  }) => {
    await generatePreview(page)

    await page.clock.setSystemTime(new Date(START.getTime() + 31 * MINUTE_MS))
    await page.evaluate(() => window.dispatchEvent(new Event('focus')))

    await expect(
      page.getByRole('heading', { name: 'This Fuselist expired' }),
    ).toBeVisible()
  })

  test('keeps the same deadline across navigation and refresh', async ({ page }) => {
    await generatePreview(page)
    await page.clock.fastForward('12:00')
    await expect(page.getByText('Expires in 18 min')).toBeVisible()

    await goTo(page, 'Library')
    await expect(page).toHaveURL(/\/library$/)
    await expect(page.getByText('Expires in 18 min')).toHaveCount(0)
    await goTo(page, 'Mix')
    await expect(page.getByText('Expires in 18 min')).toBeVisible()

    await page.reload()
    await expect(page.getByText('Expires in 18 min')).toBeVisible()
  })

  test('reconciles a save started before expiresAt whose response is lost after it', async ({
    page,
  }) => {
    const response = gate()
    const destinations = [{ status: 'publishing' as const }, publishedDestination]
    let saves = 0
    await page.route(`**/api/previews/${PREVIEW_ID}/save`, async (route) => {
      saves += 1
      await response.opened
      await route.abort('connectionreset')
    })
    await generatePreview(page)
    await page.route(`**/api/previews/${PREVIEW_ID}`, (route) =>
      route.fulfill({
        json: previewState(null, {
          expiresAt,
          playlist: null,
          destination: destinations.length > 1 ? destinations.shift() : destinations[0],
        }),
      }),
    )

    await page.getByRole('switch', { name: 'Add a cover image' }).click()
    await page.getByRole('button', { name: 'Save to Spotify' }).click()
    await expect.poll(() => saves).toBe(1)

    await page.clock.fastForward('31:00')
    await expect(page.getByRole('heading', { name: 'This Fuselist expired' })).toHaveCount(0)
    response.open()

    await expect(page.getByRole('heading', { name: 'Saved to Spotify' })).toBeVisible({
      timeout: 15_000,
    })
    expect(saves).toBe(1)
  })

  test('removes the countdown once the preview is saved', async ({ page }) => {
    await page.route(`**/api/previews/${PREVIEW_ID}/save`, (route) =>
      route.fulfill({ json: previewState(publishedDestination, { expiresAt }) }),
    )
    await generatePreview(page)
    await expect(page.getByText('Expires in 30 min')).toBeVisible()

    await page.getByRole('switch', { name: 'Add a cover image' }).click()
    await page.getByRole('button', { name: 'Save to Spotify' }).click()

    await expect(page.getByRole('heading', { name: 'Saved to Spotify' })).toBeVisible()
    await expect(page.getByText(/^Expires in/)).toHaveCount(0)
  })
})

test.describe('Guest Mode Mix result', () => {
  test('shows no countdown, because the result itself does not expire', async ({
    page,
  }) => {
    await mockGuestSession(page)
    await mockGenres(page)

    await generateJazz(
      page,
      '**/api/generate/mix',
      guestJazzPlaylist,
      'Create Fuselist',
    )

    await expect(
      page.getByRole('heading', { name: guestJazzPlaylist.name }),
    ).toBeVisible()
    await expect(page.getByText(/Expires in|has expired/)).toHaveCount(0)
  })
})

test.describe('Create with AI preview expiry', () => {
  async function openSessionExpiringIn(page: Page, minutes: number) {
    await mockEmptyLibrary(page)
    await page.addInitScript(
      (stored) => sessionStorage.setItem('melofuse.aiSession', stored),
      JSON.stringify({
        sessionId: AI_REVIEW_SESSION_ID,
        accessKey: AI_REVIEW_ACCESS_KEY,
        prompt: AI_REVIEW_PROMPT,
        playlistTitle: null,
        removedPositions: [],
        curatedResult: null,
      }),
    )
    await page.route(`**/api/ai/sessions/${AI_REVIEW_SESSION_ID}`, (route) =>
      route.fulfill({
        json: { ...generatedState(), expiresAt: minutesFromStart(minutes) },
      }),
    )
    await page.goto('/create/ai')
    await expect(page.getByText(`Expires in ${minutes} min`)).toBeVisible()
  }

  const sessions = [
    { mode: 'Spotify Mode', mockSession: mockAuthenticatedSession },
    { mode: 'Guest Mode', mockSession: mockGuestSession },
  ]

  for (const { mode, mockSession } of sessions) {
    test(`${mode} uses what is left of the session, not a new lifetime`, async ({
      page,
    }) => {
      await page.clock.install({ time: START })
      await mockSession(page)
      await openSessionExpiringIn(page, 9)

      await page.clock.fastForward('04:00')
      await expect(page.getByText('Expires in 5 min')).toBeVisible()

      await page.reload()
      await expect(page.getByText('Expires in 5 min')).toBeVisible()
    })
  }

  test('Spotify Mode blocks saving and refining at zero without remounting the player', async ({
    page,
  }) => {
    const sessionWrites: string[] = []
    page.on('request', (request) => {
      if (request.method() !== 'GET' && request.url().includes('/api/ai/')) {
        sessionWrites.push(request.url())
      }
    })
    await page.clock.install({ time: START })
    await mockAuthenticatedSession(page)
    await openSessionExpiringIn(page, 9)

    const player = page.locator('iframe[title="Spotify embed stub"]')
    await expect(player).toHaveCount(1)
    await player.evaluate((frame) => frame.setAttribute('data-before-expiry', ''))
    const save = page.getByRole('button', { name: 'Save to Spotify' })
    const refine = page.getByRole('button', { name: 'Fine-tune' })
    await expect(save).toBeEnabled()
    await expect(refine).toBeEnabled()

    await page.clock.fastForward('09:00')

    await expect(
      page.getByText(
        'You can keep listening, but it can no longer be saved or fine-tuned.',
        { exact: true },
      ),
    ).toBeVisible()
    await expect(save).toBeDisabled()
    await expect(refine).toBeDisabled()
    await expect(page.getByRole('button', { name: 'Edit title' })).toHaveCount(0)
    await expect(page.getByRole('button', { name: 'Create another' })).toBeEnabled()
    await expect(
      page.locator('iframe[title="Spotify embed stub"][data-before-expiry]'),
    ).toHaveCount(1)
    expect(sessionWrites).toEqual([])
  })

  test('Spotify Mode completes a save that was in flight when the time ran out', async ({
    page,
  }) => {
    const response = gate()
    let saves = 0
    await page.route(
      `**/api/ai/sessions/${AI_REVIEW_SESSION_ID}/publish`,
      async (route) => {
        saves += 1
        await response.opened
        await route.fulfill({
          json: { ...generatedState(), destination: publishedDestination },
        })
      },
    )
    await page.clock.install({ time: START })
    await mockAuthenticatedSession(page)
    await openSessionExpiringIn(page, 9)

    await page.getByRole('button', { name: 'Save to Spotify' }).click()
    await expect.poll(() => saves).toBe(1)
    await page.clock.fastForward('10:00')
    await expect(page.getByText(/can no longer be saved/)).toHaveCount(0)
    response.open()

    await expect(page.getByRole('heading', { name: 'Saved to Spotify' })).toBeVisible()
    expect(saves).toBe(1)
  })

  test('Spotify Mode reports an unknown outcome in place when the response is lost after zero', async ({
    page,
  }) => {
    const response = gate()
    let saves = 0
    await page.route(
      `**/api/ai/sessions/${AI_REVIEW_SESSION_ID}/publish`,
      async (route) => {
        saves += 1
        await response.opened
        await route.abort('connectionreset')
      },
    )
    await page.clock.install({ time: START })
    await mockAuthenticatedSession(page)
    await openSessionExpiringIn(page, 9)
    const player = page.locator('iframe[title="Spotify embed stub"]')
    await expect(player).toHaveCount(1)
    await player.evaluate((frame) => frame.setAttribute('data-before-expiry', ''))

    await page.getByRole('button', { name: 'Save to Spotify' }).click()
    await expect.poll(() => saves).toBe(1)
    await page.clock.fastForward('10:00')
    await page.route(`**/api/ai/sessions/${AI_REVIEW_SESSION_ID}`, (route) =>
      route.fulfill({
        status: 404,
        json: { statusCode: 404, code: 'AI_SESSION_NOT_FOUND', message: 'gone' },
      }),
    )
    response.open()

    await expect(
      page.getByText('We couldn’t confirm whether the playlist was saved.'),
    ).toBeVisible({ timeout: 15_000 })
    await expect(page.getByRole('button', { name: 'Save to Spotify' })).toBeDisabled()
    await expect(
      page.locator('iframe[title="Spotify embed stub"][data-before-expiry]'),
    ).toHaveCount(1)
    expect(saves).toBe(1)
  })

  test('Guest Mode blocks the transfer and refining at zero', async ({ page }) => {
    await page.clock.install({ time: START })
    await mockGuestSession(page)
    await openSessionExpiringIn(page, 9)
    const prepare = page.getByRole('button', { name: 'Prepare transfer' })
    await expect(prepare).toBeEnabled()

    await page.clock.fastForward('09:00')

    await expect(
      page.getByText('It can no longer be fine-tuned or transferred.', { exact: true }),
    ).toBeVisible()
    await expect(prepare).toBeDisabled()
    await expect(page.getByRole('button', { name: 'Fine-tune' })).toBeDisabled()
    await expect(page.getByRole('button', { name: 'Create another' })).toBeEnabled()
  })
})
