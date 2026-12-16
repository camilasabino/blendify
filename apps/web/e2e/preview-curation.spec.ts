import type { Page, Request } from '@playwright/test'
import type { AiSessionStateDto, TrackOccurrence } from '@melofuse/contracts'
import { expect, test } from './fixtures/test'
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
  guestJazzPlaylistWithTransfer,
  jazzPreview,
  jazzTracks,
  PREVIEW_ID,
  previewState,
  publishedDestination,
} from './fixtures/playlists'

const SOUNDIIZ_URL = 'https://app.soundiiz.com/e2e-mock-transfer'
const AI_SESSION_URL = `**/api/ai/sessions/${AI_REVIEW_SESSION_ID}`

const curatedPreview = jazzPreview({
  playlist: { ...jazzPreview().playlist, tracks: jazzTracks },
})

function posts(page: Page, pattern: RegExp): Request[] {
  const requests: Request[] = []
  page.on('request', (request) => {
    if (request.method() === 'POST' && pattern.test(new URL(request.url()).pathname)) {
      requests.push(request)
    }
  })
  return requests
}

async function generateJazz(page: Page, url: string, result: unknown, submit: string) {
  const stream = mockGenerationStream(page, url, [
    generationProgress,
    { type: 'result', playlist: result },
  ])
  await page.goto('/create/mix')
  await page
    .getByRole('group', { name: 'Artists or genres' })
    .getByText('Genres', { exact: true })
    .click()
  await page.getByRole('button', { name: /Jazz/ }).click()
  await page.getByRole('button', { name: submit }).click()
  stream.release()
  await expect(page.getByRole('heading', { name: 'Melofuse · Mix · Jazz' })).toBeVisible()
}

function removeButton(page: Page, track: string) {
  return page.getByRole('button', { name: new RegExp(`^Remove ${track} by`) })
}

test.describe('Preview curation · Spotify Mode', () => {
  test.beforeEach(async ({ page }) => {
    await mockAuthenticatedSession(page)
    await mockGenres(page)
    await mockEmptyLibrary(page)
    await page.route('**/api/player/devices', (route) => route.fulfill({ json: { devices: [] } }))
    await page.route(`**/api/previews/${PREVIEW_ID}`, (route) =>
      route.fulfill({ json: previewState(null, { playlist: curatedPreview.playlist }) }),
    )
  })

  test('removes, undoes and restores songs with the keyboard, then saves the kept songs after a reload', async ({
    page,
  }) => {
    const saves = posts(page, /\/api\/previews\/[^/]+\/save$/)
    await page.route(`**/api/previews/${PREVIEW_ID}/save`, (route) =>
      route.fulfill({
        json: previewState(
          { ...publishedDestination, positions: [1, 3] },
          { playlist: curatedPreview.playlist },
        ),
      }),
    )
    await generateJazz(page, '**/api/previews/mix', curatedPreview, 'Generate preview')
    await expect(page.getByText('3 songs · 24 min', { exact: true })).toBeVisible()

    await page.getByRole('button', { name: 'Edit songs' }).focus()
    await page.keyboard.press('Enter')
    await removeButton(page, 'Second Light').focus()
    await page.keyboard.press('Enter')
    await expect(page.getByText('Second Light', { exact: true })).toHaveCount(0)
    await expect(page.getByText('2 songs · 15 min', { exact: true })).toBeVisible()
    await expect(removeButton(page, 'Third Room')).toBeFocused()

    await page.keyboard.press('Enter')
    await expect(page.getByText('1 song · 9 min', { exact: true })).toBeVisible()
    await expect(removeButton(page, 'So What')).toHaveAttribute('aria-disabled', 'true')

    await page.getByRole('button', { name: 'Undo removing Third Room' }).click()
    await expect(page.getByText('Third Room', { exact: true })).toBeVisible()
    await page.getByRole('button', { name: 'Restore all' }).click()
    await expect(page.getByText('3 songs · 24 min', { exact: true })).toBeVisible()
    await expect(page.getByRole('button', { name: 'Restore all' })).toHaveCount(0)
    await expect(page.getByRole('button', { name: 'Done editing' })).toBeFocused()

    await removeButton(page, 'Second Light').click()
    await page.reload()
    await expect(page.getByText('2 songs · 15 min', { exact: true })).toBeVisible()
    await expect(page.getByText('Second Light', { exact: true })).toHaveCount(0)

    await page.getByRole('button', { name: 'Save to Spotify' }).click()
    await expect(page.getByRole('heading', { name: 'Saved to Spotify' })).toBeVisible()
    expect(saves).toHaveLength(1)
    expect(saves[0].postDataJSON().trackSelection).toEqual([
      { position: 1, trackId: 'track-1' },
      { position: 3, trackId: 'track-3' },
    ])
    await expect(page.getByRole('button', { name: 'Edit songs' })).toHaveCount(0)
    await expect(page.getByText('Second Light', { exact: true })).toHaveCount(0)
    await expect(page.getByText('Third Room', { exact: true })).toBeVisible()
  })

  test('a second tab shows the name and songs the first tab actually saved', async ({
    context,
    page,
  }) => {
    let savedPositions: number[] | null = null
    let savedName: string | null = null
    const openTab = async (tab: Page, title: string) => {
      await tab.route(`**/api/previews/${PREVIEW_ID}/save`, (route) => {
        const selection = route.request().postDataJSON().trackSelection as TrackOccurrence[]
        savedPositions ??= selection.map(({ position }) => position)
        savedName ??= route.request().postDataJSON().name as string
        return route.fulfill({
          json: previewState(
            { ...publishedDestination, positions: savedPositions },
            { playlist: { ...curatedPreview.playlist, name: savedName } },
          ),
        })
      })
      await generateJazz(tab, '**/api/previews/mix', curatedPreview, 'Generate preview')
      await tab.getByRole('button', { name: 'Edit title' }).click()
      await tab.getByRole('textbox', { name: 'Playlist title' }).fill(title)
      await tab.getByRole('button', { name: 'Done' }).click()
      await tab.getByRole('button', { name: 'Edit songs' }).click()
    }

    const second = await context.newPage()
    await mockAuthenticatedSession(second)
    await mockGenres(second)
    await mockEmptyLibrary(second)
    await openTab(page, 'Morning set')
    await openTab(second, 'Night set')
    await removeButton(page, 'Second Light').click()
    await removeButton(second, 'Third Room').click()

    await page.bringToFront()
    await page.getByRole('button', { name: 'Save to Spotify' }).click()
    await expect(page.getByRole('heading', { name: 'Saved to Spotify' })).toBeVisible()
    await expect(page.getByText(/different selection of songs/)).toHaveCount(0)

    await second.bringToFront()
    await second.getByRole('button', { name: 'Save to Spotify' }).click()
    await expect(second.getByRole('heading', { name: 'Saved to Spotify' })).toBeVisible()
    await expect(second.getByText(/different selection of songs/)).toBeVisible()
    await expect(second.getByRole('heading', { name: 'Morning set' })).toBeVisible()
    await expect(second.getByRole('heading', { name: 'Night set' })).toHaveCount(0)
    await expect(second.getByText('Third Room', { exact: true })).toBeVisible()
    await expect(second.getByText('Second Light', { exact: true })).toHaveCount(0)
    expect(savedPositions).toEqual([1, 3])
  })

  test('keeps the edit controls reachable on a small screen', async ({ page }) => {
    await page.setViewportSize({ width: 320, height: 720 })
    await generateJazz(page, '**/api/previews/mix', curatedPreview, 'Generate preview')

    await page.getByRole('button', { name: 'Edit songs' }).click()
    const remove = removeButton(page, 'Second Light')
    await remove.scrollIntoViewIfNeeded()
    await expect(remove).toBeInViewport({ ratio: 1 })
    const box = await remove.boundingBox()
    expect(box?.width).toBeGreaterThanOrEqual(40)
    expect(box?.height).toBeGreaterThanOrEqual(40)
    const overflow = await page.evaluate(
      () => document.documentElement.scrollWidth - document.documentElement.clientWidth,
    )
    expect(overflow).toBeLessThanOrEqual(0)
  })
})

test.describe('Preview curation · Guest Mode', () => {
  test.beforeEach(async ({ page }) => {
    await mockGuestSession(page)
    await mockGenres(page)
  })

  test('transfers only the kept songs and prepares a new transfer after another edit', async ({
    page,
  }) => {
    const transfers = posts(page, /^\/api\/transfers$/)
    await page.route('**/api/transfers', (route) =>
      route.fulfill({
        json: { url: SOUNDIIZ_URL, expiresAt: '2099-01-01T00:00:00.000Z', trackCount: 2 },
      }),
    )
    await generateJazz(
      page,
      '**/api/generate/mix',
      { ...guestJazzPlaylistWithTransfer, tracks: jazzTracks },
      'Generate playlist',
    )

    await page.getByRole('button', { name: 'Edit songs' }).click()
    await removeButton(page, 'Second Light').click()
    await page.reload()
    await expect(page.getByText('Second Light', { exact: true })).toHaveCount(0)

    await page.getByRole('button', { name: 'Prepare transfer' }).click()
    await expect(page.getByRole('link', { name: /Continue on Soundiiz/ })).toBeVisible()
    expect(transfers[0].postDataJSON()).toEqual({
      transferToken: 'e2e-transfer-token',
      trackPositions: [1, 3],
    })

    await page.getByRole('button', { name: 'Edit songs' }).click()
    await removeButton(page, 'Third Room').click()
    await expect(page.getByRole('link', { name: /Continue on Soundiiz/ })).toHaveCount(0)
    await expect(page.getByRole('button', { name: 'Prepare transfer' })).toBeVisible()
  })
})

test.describe('Preview curation · Create with AI', () => {
  async function restoreAi(page: Page, initial: AiSessionStateDto) {
    let current = initial
    await page.addInitScript({
      content: `sessionStorage.getItem('melofuse.aiSession') || sessionStorage.setItem('melofuse.aiSession', ${JSON.stringify(
        JSON.stringify({
          sessionId: AI_REVIEW_SESSION_ID,
          accessKey: AI_REVIEW_ACCESS_KEY,
          prompt: AI_REVIEW_PROMPT,
          playlistTitle: null,
          removedPositions: [],
          curatedResult: null,
        }),
      )})`,
    })
    await page.route(AI_SESSION_URL, (route) => route.fulfill({ json: current }))
    await page.route(`${AI_SESSION_URL}/transfer`, (route) => {
      const selection = route.request().postDataJSON().trackSelection as TrackOccurrence[]
      current = generatedState({
        trackCount: 4,
        destination: {
          status: 'transfer_prepared',
          transfer: {
            url: SOUNDIIZ_URL,
            expiresAt: '2099-01-01T00:00:00.000Z',
            trackCount: selection.length,
          },
          positions: selection.map(({ position }) => position),
        },
      })
      return route.fulfill({ json: current })
    })
  }

  test('prepares a transfer for the kept songs and never reuses it for another selection', async ({
    page,
  }) => {
    await mockGuestSession(page)
    const transfers = posts(page, /\/transfer$/)
    const initial = generatedState({ trackCount: 4 })
    await restoreAi(page, initial)
    const tracks =
      initial.execution?.status === 'generated' ? initial.execution.playlist.tracks : []
    await page.goto('/create/ai')
    await expect(page.getByRole('heading', { name: 'Melofuse · Mix · Radiohead + Interpol' })).toBeVisible()

    await page.getByRole('button', { name: 'Edit songs' }).click()
    await removeButton(page, tracks[1].name).click()
    await page.getByRole('button', { name: 'Prepare transfer' }).click()
    await expect(page.getByRole('link', { name: /Continue on Soundiiz/ })).toBeVisible()
    expect(transfers[0].postDataJSON().trackSelection).toEqual([
      { position: 1, trackId: tracks[0].id },
      { position: 3, trackId: tracks[2].id },
      { position: 4, trackId: tracks[3].id },
    ])

    await page.reload()
    await expect(page.getByRole('link', { name: /Continue on Soundiiz/ })).toBeVisible()
    await expect(page.getByText(tracks[1].name, { exact: true })).toHaveCount(0)

    await page.getByRole('button', { name: `Undo removing ${tracks[1].name}` }).click()
    await expect(page.getByRole('link', { name: /Continue on Soundiiz/ })).toHaveCount(0)
    await expect(page.getByRole('button', { name: 'Prepare transfer' })).toBeVisible()
  })
})
