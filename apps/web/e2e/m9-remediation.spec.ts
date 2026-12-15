import { expect, test } from './fixtures/test'
import {
  mockAuthenticatedSession,
  mockEmptyLibrary,
} from './fixtures/api-mocks'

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
    await page.goto('/app')
    await page.getByRole('button', { name: /Language:/ }).click()
    const selected = page.getByRole('menuitemradio', { name: 'English' })
    await expect(selected).toBeVisible()

    const sample = await selected.evaluate((element) => {
      const style = getComputedStyle(element)
      let node: HTMLElement | null = element
      let background = 'rgb(20, 17, 14)'
      while (node) {
        const bg = getComputedStyle(node).backgroundColor
        if (bg.startsWith('rgb') && !bg.includes('0, 0, 0, 0') && bg !== 'rgba(0, 0, 0, 0)') {
          background = bg
          break
        }
        node = node.parentElement
      }
      return { color: style.color, background, fontSize: style.fontSize }
    })

    expect(contrastRatio(sample.color, sample.background)).toBeGreaterThanOrEqual(4.5)
    expect(Number.parseFloat(sample.fontSize)).toBeGreaterThanOrEqual(14.5)
  })
})
