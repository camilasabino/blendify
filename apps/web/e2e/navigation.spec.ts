import { expect, test } from './fixtures/test'
import {
  mockAuthenticatedSession,
  mockEmptyLibrary,
  mockGuestSession,
} from './fixtures/api-mocks'

const NARROW_VIEWPORT = { width: 320, height: 640 }

const LOCALES = [
  { lang: 'en', create: 'Create', library: 'Library', account: 'Account menu: Camila' },
  { lang: 'es', create: 'Crear', library: 'Biblioteca', account: 'Menú de cuenta: Camila' },
  { lang: 'pt', create: 'Criar', library: 'Biblioteca', account: 'Menu da conta: Camila' },
] as const

test.describe('Header at 320 px', () => {
  test.use({ viewport: NARROW_VIEWPORT })

  for (const { lang, create, library, account } of LOCALES) {
    test(`keeps Create and Library readable in ${lang}`, async ({ page }) => {
      await mockAuthenticatedSession(page)
      await mockEmptyLibrary(page)
      await page.goto(`/create?lang=${lang}`)

      const nav = page.getByRole('navigation').first()
      const links = nav.getByRole('link')
      await expect(links).toHaveText([create, library])

      for (const link of await links.all()) {
        await expect(link).toBeVisible()
        const clipped = await link.evaluate((element) => element.scrollWidth > element.clientWidth)
        expect(clipped).toBe(false)
      }

      await expect(page.getByRole('button', { name: account })).toBeVisible()

      const wordmark = page.getByRole('link', { name: /Melofuse|Início|Inicio/ }).first()
      const wordmarkText = wordmark.locator('span', { hasText: 'Melofuse' }).last()
      expect(await wordmarkText.evaluate((element) => element.getBoundingClientRect().width)).toBeLessThanOrEqual(1)

      const overflows = await page.evaluate(
        () => document.documentElement.scrollWidth > document.documentElement.clientWidth,
      )
      expect(overflows).toBe(false)
    })
  }

  test('keeps the Guest header inside the viewport', async ({ page }) => {
    await mockGuestSession(page)
    await page.goto('/create')

    await expect(page.getByRole('navigation').first().getByRole('link')).toHaveText(['Create'])
    await expect(page.getByRole('button', { name: 'Connect Spotify' }).first()).toBeVisible()
    const overflows = await page.evaluate(
      () => document.documentElement.scrollWidth > document.documentElement.clientWidth,
    )
    expect(overflows).toBe(false)
  })
})

test.describe('Header on desktop', () => {
  test.use({ viewport: { width: 1440, height: 900 } })

  test('shows the brand wordmark next to the primary destinations', async ({ page }) => {
    await mockAuthenticatedSession(page)
    await mockEmptyLibrary(page)
    await page.goto('/create')

    await expect(page.getByRole('link', { name: 'Melofuse home' })).toContainText('Melofuse')
  })
})

test.describe('Navigation by keyboard', () => {
  test('reaches the primary destinations and the account menu with a visible focus ring', async ({
    page,
  }) => {
    await mockAuthenticatedSession(page)
    await mockEmptyLibrary(page)
    await page.goto('/create')
    await expect(page.getByRole('heading', { level: 1 })).toBeVisible()

    const stops: string[] = []
    for (let step = 0; step < 6; step += 1) {
      await page.keyboard.press('Tab')
      const focused = page.locator(':focus')
      const label = await focused.evaluate(
        (element) => element.getAttribute('aria-label') ?? element.textContent?.trim() ?? '',
      )
      stops.push(label)
      if (label.startsWith('Account menu')) {
        const outline = await focused.evaluate((element) => getComputedStyle(element).outlineStyle)
        expect(outline).not.toBe('none')
        break
      }
    }
    expect(stops).toContain('Create')
    expect(stops).toContain('Library')
    expect(stops.at(-1)).toMatch(/^Account menu/)

    await page.keyboard.press('Enter')
    await expect(page.getByRole('menuitemcheckbox', { name: /Save to Library/ })).toBeVisible()
    await page.keyboard.press('Escape')
    await expect(page.getByRole('button', { name: 'Account menu: Camila' })).toBeFocused()
  })

  test('shows Melofusions and Stats inside Library and marks the current one', async ({ page }) => {
    await mockAuthenticatedSession(page)
    await mockEmptyLibrary(page)
    await page.goto('/library')

    const sections = page.getByRole('navigation', { name: 'Library sections' })
    await expect(sections.getByRole('link')).toHaveText(['Melofusions', 'Stats'])
    await expect(sections.getByRole('link', { name: 'Melofusions' })).toHaveAttribute(
      'aria-current',
      'page',
    )
    await expect(
      page.getByRole('navigation', { name: 'Main menu' }).getByRole('link', { name: 'Library' }),
    ).toHaveAttribute('aria-current', 'page')
  })
})
