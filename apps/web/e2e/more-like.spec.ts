import type { Page } from '@playwright/test'
import { expect, test } from './fixtures/test'
import { mockGenres, mockGuestSession } from './fixtures/api-mocks'

const seed = { id: 'sade', name: 'Sade', imageUrl: null }
const suggested = { id: 'alex-turner', name: 'Alex Turner', imageUrl: null }

async function openMix(
  page: Page,
  resolution: { artists: (typeof suggested)[]; unresolved: string[] },
) {
  const resolveBodies: unknown[] = []
  await mockGuestSession(page)
  await mockGenres(page)
  await page.route('**/api/artists/search**', (route) =>
    route.fulfill({ json: { artists: [seed] } }),
  )
  await page.route('**/api/artists/similar**', (route) =>
    route.fulfill({
      json: {
        artists: [{ name: suggested.name }],
        hasMore: false,
        source: 'lastfm',
      },
    }),
  )
  await page.route('**/api/artists/resolve', (route) => {
    resolveBodies.push(route.request().postDataJSON())
    return route.fulfill({ status: 201, json: resolution })
  })
  await page.goto('/create/mix')
  return resolveBodies
}

async function clickSuggestion(page: Page) {
  await page.getByRole('combobox', { name: 'Artists' }).fill(seed.name)
  await page.getByRole('option', { name: seed.name }).click()
  await page.getByRole('button', { name: `Add ${suggested.name}` }).click()
}

test.describe('More like', () => {
  test('announces a suggestion the API could not identify and adds nothing', async ({
    page,
  }) => {
    const bodies = await openMix(page, {
      artists: [],
      unresolved: [suggested.name],
    })

    await clickSuggestion(page)

    await expect(page.getByRole('alert')).toHaveText(
      'Couldn’t add that artist. Try searching for them instead.',
    )
    await expect(
      page.getByRole('button', { name: `Remove ${suggested.name}` }),
    ).toHaveCount(0)
    expect(bodies).toEqual([
      { names: [suggested.name], origin: 'suggestion' },
    ])
  })

  test('adds a suggestion the API identified', async ({ page }) => {
    const bodies = await openMix(page, {
      artists: [suggested],
      unresolved: [],
    })

    await clickSuggestion(page)

    await expect(
      page.getByRole('button', { name: `Remove ${suggested.name}` }),
    ).toBeVisible()
    await expect(page.getByRole('alert')).toHaveCount(0)
    expect(bodies).toEqual([
      { names: [suggested.name], origin: 'suggestion' },
    ])
  })

  test('resolves a pasted list without a suggestion origin', async ({
    page,
  }) => {
    const bodies = await openMix(page, {
      artists: [suggested],
      unresolved: [],
    })

    await page.getByRole('button', { name: 'Paste a list of artists' }).click()
    await page
      .getByRole('textbox', { name: 'Paste a list of artists' })
      .fill(suggested.name)
    await page.getByRole('button', { name: 'Add artists' }).click()

    await expect(
      page.getByRole('button', { name: `Remove ${suggested.name}` }),
    ).toBeVisible()
    expect(bodies).toEqual([{ names: [suggested.name] }])
  })
})
