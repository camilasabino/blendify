import { render, screen } from '@testing-library/react'
import { BlendifyLogo, BlendifyMark } from './blendify-mark'

describe('BlendifyMark', () => {
  it('draws the five independent bars of the Tracklist B', () => {
    const { container } = render(<BlendifyMark />)

    expect(screen.getByRole('img', { name: 'Blendify' })).toBeInTheDocument()
    expect(container.querySelectorAll('rect')).toHaveLength(5)
    expect(container.querySelector('path')).toBeNull()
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
