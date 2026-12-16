import { render } from '@testing-library/react'
import { melofuseIsotypeCuts } from '@/components/brand/melofuse-isotype'
import { RecordDisc } from '@/components/brand/record-disc'

const bands = ['#c47a5a', '#d7c4a3'] as const

describe('RecordDisc', () => {
  it('centers the master-cut isotype, 36 units wide, on the amber label', () => {
    const { container } = render(<RecordDisc bands={bands} label="brand" />)
    const mark = container.querySelector('path')

    expect(mark).toHaveAttribute('d', melofuseIsotypeCuts.master.path)
    expect(mark).toHaveClass('fill-charcoal-950')
    expect(mark?.parentElement).toHaveAttribute(
      'transform',
      `translate(100.6 99.6) scale(${36 / 115}) translate(-57.5 -50)`,
    )
    expect(container.querySelector('circle.fill-accent')).toHaveAttribute('r', '31')
  })

  it('spins the label mark around the disc axis, without the optical offset', () => {
    const { container } = render(<RecordDisc bands={bands} label="brand" spinning />)
    const mark = container.querySelector('path')

    expect(mark?.parentElement).toHaveAttribute(
      'transform',
      `translate(100 100) scale(${36 / 115}) translate(-57.5 -50)`,
    )
    expect(mark?.parentElement?.parentElement).toHaveClass(
      'origin-[100px_100px]',
      'motion-safe:animate-record-spin',
    )
  })

  it('stays still unless asked to spin', () => {
    const { container } = render(<RecordDisc bands={bands} label="brand" />)

    expect(container.querySelector('.motion-safe\\:animate-record-spin')).toBeNull()
  })

  it('draws every line-art ring with the shared stroke at full opacity', () => {
    const { container } = render(<RecordDisc bands={bands} lineArt />)
    const rings = container.querySelectorAll('g[stroke] circle')

    expect(rings.length).toBeGreaterThan(0)
    for (const ring of rings) {
      expect(ring).toHaveClass('line-art')
      expect(ring).not.toHaveAttribute('stroke-opacity')
    }
    expect(container.querySelector('circle')).toHaveClass('line-art', 'stroke-charcoal-500')
    expect(container.querySelector('[stroke-width]')).toBeNull()
  })

  it('draws a charcoal spindle instead of a logo', () => {
    const { container } = render(<RecordDisc bands={bands} label="spindle" />)

    expect(container.querySelector('path')).toBeNull()
    expect(container.querySelector('circle.fill-charcoal-950')).toHaveAttribute('r', '8')
    expect(container.querySelectorAll('circle.fill-accent')).toHaveLength(1)
  })

  it('leaves the label empty when plain', () => {
    const { container } = render(<RecordDisc bands={bands} label="plain" />)

    expect(container.querySelector('path')).toBeNull()
    expect(container.querySelector('circle.fill-charcoal-950')).toBeNull()
    expect(container.querySelector('circle.fill-accent')).not.toBeNull()
  })
})
