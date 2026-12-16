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
