import type { Page, Route } from '@playwright/test'
import { TERMS_VERSION } from '@melofuse/contracts'
import type {
  GenreDto,
  RecipeArtwork,
  UserDto,
  UserUsageStats,
} from '@melofuse/contracts'

const ACCEPTED_TERMS = { version: TERMS_VERSION, accepted: true }

export const testUser: UserDto = {
  id: 'user-1',
  displayName: 'Camila',
  imageUrl: null,
}

export async function mockGuestSession(page: Page): Promise<void> {
  await page.route('**/api/auth/me', (route) =>
    route.fulfill({ json: { user: null, spotifyAccess: true, terms: ACCEPTED_TERMS } }),
  )
}

export async function mockAuthenticatedSession(
  page: Page,
  user: UserDto = testUser,
): Promise<void> {
  await page.route('**/api/auth/me', (route) =>
    route.fulfill({ json: { user, spotifyAccess: true, terms: ACCEPTED_TERMS } }),
  )
}

export async function mockRestrictedSession(
  page: Page,
  user: UserDto | null = null,
): Promise<void> {
  await page.route('**/api/auth/me', (route) =>
    route.fulfill({ json: { user, spotifyAccess: false, terms: ACCEPTED_TERMS } }),
  )
}

export async function mockLogout(page: Page): Promise<void> {
  await page.route('**/api/auth/logout', async (route) => {
    await page.unroute('**/api/auth/me')
    await mockGuestSession(page)
    await route.fulfill({ json: { ok: true } })
  })
}

export async function mockGenres(
  page: Page,
  genres: GenreDto[] = [{ id: 'jazz', name: 'Jazz' }],
): Promise<void> {
  await page.route('**/api/genres', (route) => route.fulfill({ json: { genres } }))
  await page.route('**/api/genres/explore?*', (route) =>
    route.fulfill({ json: { genres: [], hasMore: false } }),
  )
}

export async function mockRecipeArtwork(page: Page): Promise<void> {
  await page.route('**/api/catalog/artwork', (route) =>
    route.fulfill({ json: { artists: {}, tracks: {} } satisfies RecipeArtwork }),
  )
}

export async function mockEmptyUsageStats(page: Page): Promise<void> {
  await page.route('**/api/stats', (route) =>
    route.fulfill({
      json: {
        artistMixCount: 0,
        genreMixCount: 0,
        uniqueArtists: 0,
        uniqueGenres: 0,
        topArtists: [],
        topGenres: [],
      } satisfies UserUsageStats,
    }),
  )
}

export async function mockEmptyLibrary(page: Page): Promise<void> {
  await page.route(/\/api\/playlists(\?.*)?$/, (route) =>
    route.fulfill({
      json: { playlists: [], total: 0, limit: 10, offset: 0 },
    }),
  )
  await page.route('**/api/playlists/availability', (route) =>
    route.fulfill({
      json: {
        completed: true,
        checkedCount: 0,
        availableCount: 0,
        absentCount: 0,
        notFoundCount: 0,
        unchangedCount: 0,
        error: null,
      },
    }),
  )
}

function ndjsonBody(events: readonly unknown[]): string {
  return `${events.map((event) => JSON.stringify(event)).join('\n')}\n`
}

/**
 * Holds a generation endpoint open until the test releases it, then fulfils
 * it with real progress + result NDJSON events (not a JSON shortcut). Gating
 * the response is what makes the "working" UI state observable: a mocked
 * response is otherwise served fast enough that React never paints it
 * between the submit and the terminal result.
 */
export function mockGenerationStream(
  page: Page,
  url: string | ((url: URL) => boolean),
  events: readonly unknown[],
): { release: () => void } {
  let releaseGate: () => void = () => {}
  const gate = new Promise<void>((resolve) => {
    releaseGate = resolve
  })
  void page.route(url, async (route: Route) => {
    if (route.request().method() !== 'POST') {
      return route.fallback()
    }
    await gate
    try {
      await route.fulfill({
        status: 200,
        contentType: 'application/x-ndjson',
        body: ndjsonBody(events),
      })
    } catch {
      // The request may already be gone (e.g. aborted by a logout mid-flight).
    }
  })
  return { release: () => releaseGate() }
}

/**
 * Leaves a generation request pending indefinitely, so a logout can be
 * triggered while the request is genuinely in flight.
 */
export function mockPendingGeneration(
  page: Page,
  url: string,
): { release: () => void } {
  return mockGenerationStream(page, url, [])
}
