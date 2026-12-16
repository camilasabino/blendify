import { render, screen } from '@testing-library/react'
import { melofuseIsotypeCuts } from '@/components/brand/melofuse-isotype'
import { MelofuseLogo, MelofuseMark } from '@/components/brand/melofuse-mark'

describe('MelofuseMark', () => {
  it.each([
    ['master', '0 0 115 100', '115 / 100'],
    ['small', '0 0 117 100', '117 / 100'],
  ] as const)('draws the %s cut in currentColor on its own box', (cut, viewBox, aspectRatio) => {
    const { container } = render(<MelofuseMark cut={cut} />)

    const svg = container.querySelector('svg')
    const path = container.querySelector('path')
    expect(screen.getByRole('img', { name: 'Melofuse' })).toBeInTheDocument()
    expect(svg).toHaveAttribute('viewBox', viewBox)
    expect(svg?.style.aspectRatio).toBe(aspectRatio)
    expect(svg).toHaveClass('w-auto')
    expect(path).toHaveAttribute('fill', 'currentColor')
    expect(path).toHaveAttribute('d', melofuseIsotypeCuts[cut].path)
    expect(container.querySelectorAll('path')).toHaveLength(1)
    expect(container.querySelector('rect')).toBeNull()
  })

  it('keeps the approved geometry of both cuts', () => {
    expect(melofuseIsotypeCuts.master.path).toBe(
      'M0 0 L50 50 L0 100 Z M50 50 L80 20 L80 50 L50 80 Z M85 0 L100 0 A15 15 0 0 1 115 15 L115 100 L85 100 Z',
    )
    expect(melofuseIsotypeCuts.small.path).toBe(
      'M0 0 L50 50 L0 100 Z M50 50 L78 22 L78 56 L50 84 Z M87 0 L102 0 A15 15 0 0 1 117 15 L117 100 L87 100 Z',
    )
  })

  it('hides itself from assistive technology when decorative', () => {
    const { container } = render(<MelofuseMark cut="master" decorative />)

    expect(screen.queryByRole('img')).toBeNull()
    expect(container.querySelector('svg')).toHaveAttribute('aria-hidden', 'true')
  })
})

describe('MelofuseLogo', () => {
  it('pairs a decorative small-cut mark with the live wordmark text', () => {
    const { container } = render(<MelofuseLogo />)

    expect(screen.getByText('Melofuse')).toBeVisible()
    expect(screen.queryByRole('img')).toBeNull()
    expect(container.querySelector('path')).toHaveAttribute('d', melofuseIsotypeCuts.small.path)
    expect(container.querySelector('svg')).toHaveClass('h-[1.12em]')
    expect(container.firstElementChild).toHaveClass('gap-[0.44em]')
  })
})
