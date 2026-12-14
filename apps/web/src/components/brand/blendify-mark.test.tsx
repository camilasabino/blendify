import { render, screen } from '@testing-library/react'
import { BlendifyLogo, BlendifyMark, blendifyMarkPath } from './blendify-mark'

describe('BlendifyMark', () => {
  it('draws the modular B in currentColor', () => {
    const { container } = render(<BlendifyMark />)

    const path = container.querySelector('path')
    expect(screen.getByRole('img', { name: 'Blendify' })).toBeInTheDocument()
    expect(path).toHaveAttribute('fill', 'currentColor')
    expect(path).toHaveAttribute('d', blendifyMarkPath)
    expect(container.querySelectorAll('path')).toHaveLength(1)
    expect(container.querySelector('rect')).toBeNull()
  })

  it('hides itself from assistive technology when decorative', () => {
    const { container } = render(<BlendifyMark decorative />)

    expect(screen.queryByRole('img')).toBeNull()
    expect(container.querySelector('svg')).toHaveAttribute('aria-hidden', 'true')
  })
})

describe('BlendifyLogo', () => {
  it('pairs a decorative mark with the live wordmark text', () => {
    render(<BlendifyLogo />)

    expect(screen.getByText('Blendify')).toBeVisible()
    expect(screen.queryByRole('img')).toBeNull()
  })
})
