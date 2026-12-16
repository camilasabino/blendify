import { expect, test } from './fixtures/test'
import {
  mockAuthenticatedSession,
  mockEmptyLibrary,
  mockGenerationStream,
  mockGenres,
  mockGuestSession,
} from './fixtures/api-mocks'
import { generationProgress, guestJazzPlaylist } from './fixtures/playlists'

function contrastRatio(fg: string, bg: string): number {
  function parse(color: string) {
    const match = color.match(/rgba?\(([0-9.]+)[,\s]+([0-9.]+)[,\s]+([0-9.]+)/)
    if (!match) {
      throw new Error(`unparsed color: ${color}`)
    }
    return [Number(match[1]), Number(match[2]), Number(match[3])] as const
  }
  function lin(channel: number) {
    const value = channel / 255
    return value <= 0.04045 ? value / 12.92 : ((value + 0.055) / 1.055) ** 2.4
  }
  function lum([r, g, b]: readonly [number, number, number]) {
    return 0.2126 * lin(r) + 0.7152 * lin(g) + 0.0722 * lin(b)
  }
  const a = lum(parse(fg))
  const b = lum(parse(bg))
  return (Math.max(a, b) + 0.05) / (Math.min(a, b) + 0.05)
}

test.describe('M9 remediation', () => {
  test('language menu selected option meets AA contrast on raised surfaces', async ({
    page,
  }) => {
    await mockAuthenticatedSession(page)
    await mockEmptyLibrary(page)
    await page.goto('/create')
    const language = page.getByRole('button', {
      name: 'Language: EN (English)',
    })
    await expect(language).toHaveAccessibleName('Language: EN (English)')
    await language.click()
    const selected = page.getByRole('menuitemradio', { name: 'English' })
    await expect(selected).toBeVisible()

    const sample = await selected.evaluate((element) => {
      const style = getComputedStyle(element)
      let node: HTMLElement | null = element
      let background = 'rgb(20, 17, 14)'
      while (node) {
        const bg = getComputedStyle(node).backgroundColor
        if (
          bg.startsWith('rgb') &&
          !bg.includes('0, 0, 0, 0') &&
          bg !== 'rgba(0, 0, 0, 0)'
        ) {
          background = bg
          break
        }
        node = node.parentElement
      }
      return { color: style.color, background, fontSize: style.fontSize }
    })

    expect(
      contrastRatio(sample.color, sample.background),
    ).toBeGreaterThanOrEqual(4.5)
    expect(Number.parseFloat(sample.fontSize)).toBeGreaterThanOrEqual(14.5)
  })

  test('guest Mix preview uses two columns when settings are collapsed on wide desktops', async ({
    page,
  }) => {
    await mockGuestSession(page)
    await mockGenres(page)
    mockGenerationStream(page, '**/api/generate/mix', [
      generationProgress,
      { type: 'result', playlist: guestJazzPlaylist },
    ]).release()

    await page.setViewportSize({ width: 1440, height: 900 })
    await page.goto('/create/mix')
    await page
      .getByRole('group', { name: 'Artists or genres' })
      .getByText('Genres', { exact: true })
      .click()
    await page.getByRole('button', { name: 'Jazz' }).click()
    await page.getByRole('button', { name: 'Generate playlist' }).click()
    await expect(
      page.getByRole('heading', { name: 'Melofuse · Mix · Jazz' }),
    ).toBeVisible()

    const layout = await page.evaluate(() => {
      const workspace = [...document.querySelectorAll('div')].find((element) =>
        element.className.includes('lg:items-start'),
      )
      const stageGrid = [...document.querySelectorAll('div')].find((element) =>
        element.className.includes('@min-[52rem]:grid-cols'),
      )
      const songs = document.querySelector(
        '[aria-label="Songs in this playlist"]',
      )
      return {
        workspaceCols: workspace
          ? getComputedStyle(workspace).gridTemplateColumns
          : null,
        workspaceWidth: workspace
          ? Math.round(workspace.getBoundingClientRect().width)
          : null,
        stageCols: stageGrid
          ? getComputedStyle(stageGrid).gridTemplateColumns
          : null,
        stageWidth: stageGrid
          ? Math.round(stageGrid.getBoundingClientRect().width)
          : null,
        songTop: songs ? Math.round(songs.getBoundingClientRect().top) : null,
      }
    })

    expect(layout.workspaceCols?.split(' ').length ?? 0).toBe(1)
    expect(layout.stageWidth ?? 0).toBeGreaterThanOrEqual(832)
    expect(layout.stageCols?.split(' ').length ?? 0).toBe(2)
  })

  test('closed confirm dialogs are absent from the accessibility tree', async ({
    page,
  }) => {
    await mockAuthenticatedSession(page)
    await mockEmptyLibrary(page)
    await page.goto('/create')
    await expect(page.getByRole('heading', { level: 1 })).toBeVisible()
    await expect(
      page.getByRole('heading', {
        name: 'Disconnect Spotify and delete your Melofuse account?',
      }),
    ).toHaveCount(0)

    await page.getByRole('button', { name: /Account menu/ }).click()
    await page.getByRole('menuitem', { name: /Disconnect Spotify/ }).click()
    await expect(
      page.getByRole('dialog', {
        name: 'Disconnect Spotify and delete your Melofuse account?',
      }),
    ).toBeVisible()
    await page.keyboard.press('Escape')
    await expect(page.getByRole('dialog')).toHaveCount(0)
  })
})
