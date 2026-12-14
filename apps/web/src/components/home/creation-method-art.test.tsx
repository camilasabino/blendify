import { render } from '@testing-library/react'
import { CreationMethodArt } from '@/components/home/creation-method-art'

function visibleText(container: HTMLElement): string {
  return container.textContent?.replace(/\s/g, '') ?? ''
}

function classNames(container: HTMLElement): string[] {
  return [...container.querySelectorAll('[class]')].map(
    (element) => element.getAttribute('class') ?? '',
  )
}

function circleGeometry(circle: Element) {
  return {
    cx: Number(circle.getAttribute('cx')),
    cy: Number(circle.getAttribute('cy')),
    r: Number(circle.getAttribute('r')),
  }
}

function contains(outer: Element, inner: Element) {
  const a = circleGeometry(outer)
  const b = circleGeometry(inner)

  return Math.hypot(a.cx - b.cx, a.cy - b.cy) + b.r < a.r
}

describe('CreationMethodArt', () => {
  it('draws mix as two discs fusing, without a record or names', () => {
    const { container } = render(<CreationMethodArt id="mix" />)

    expect(visibleText(container)).toBe('')
    expect(container.querySelector('svg')).toHaveAttribute('aria-hidden', 'true')
    expect(container.querySelector('svg')).toHaveAttribute('preserveAspectRatio', 'xMidYMid meet')
    expect(container.querySelectorAll('circle.fill-ink')).toHaveLength(1)
    expect(container.querySelectorAll('circle.fill-accent')).toHaveLength(1)
    expect(container.querySelectorAll('circle.fill-amber-700')).toHaveLength(1)
    expect(container.querySelector('.fill-amber-700')?.getAttribute('clip-path')).toMatch(/^url\(#/)
    expect(container.querySelector('rect, polygon, path, ellipse, line')).toBeNull()
    expect(classNames(container).join(' ')).not.toMatch(/clay|sand|sage/)
  })

  it('draws discover as three nested discs, without names', () => {
    const { container } = render(<CreationMethodArt id="discover" />)
    const [outer, middle, inner] = [...container.querySelectorAll('circle')]

    expect(visibleText(container)).toBe('')
    expect(outer).toHaveClass('fill-accent')
    expect(middle).toHaveClass('fill-amber-700')
    expect(inner).toHaveClass('fill-ink')
    expect(contains(outer, middle)).toBe(true)
    expect(contains(middle, inner)).toBe(true)
    expect(container.querySelector('rect, polygon, path, ellipse, line, clipPath')).toBeNull()
  })

  it('draws create with ai as a whole disc, a level rectangle, and an equilateral triangle', () => {
    const { container } = render(<CreationMethodArt id="ai" />)
    const svg = container.querySelector('svg')
    const [, , width, height] = svg?.getAttribute('viewBox')?.split(' ').map(Number) ?? []
    const disc = circleGeometry(container.querySelector('circle.fill-accent')!)
    const sheet = container.querySelector('rect.fill-ink')
    const points = container.querySelector('polygon.fill-accent')?.getAttribute('points')?.trim().split(/\s+/)
      .map((point) => point.split(',').map(Number)) ?? []
    const [a, b, c] = points
    const sides = [
      Math.hypot(a[0] - b[0], a[1] - b[1]),
      Math.hypot(b[0] - c[0], b[1] - c[1]),
      Math.hypot(c[0] - a[0], c[1] - a[1]),
    ]

    expect(visibleText(container)).toBe('')
    expect(disc.cy - disc.r).toBeGreaterThanOrEqual(0)
    expect(disc.cy + disc.r).toBeLessThanOrEqual(height)
    expect(disc.cx - disc.r).toBeGreaterThanOrEqual(0)
    expect(disc.cx + disc.r).toBeLessThanOrEqual(width)
    expect(sheet).toHaveAttribute('width')
    expect(sheet).toHaveAttribute('height')
    expect(points).toHaveLength(3)
    expect(b[1]).toBeCloseTo(c[1])
    expect(sides[0]).toBeCloseTo(sides[1])
    expect(sides[1]).toBeCloseTo(sides[2])
    expect(container.querySelectorAll('rect.fill-amber-700')).toHaveLength(2)
    for (const fusion of container.querySelectorAll('.fill-amber-700')) {
      expect(fusion.getAttribute('clip-path')).toMatch(/^url\(#/)
    }
    expect(container.querySelector('path, ellipse, line')).toBeNull()
  })
})
