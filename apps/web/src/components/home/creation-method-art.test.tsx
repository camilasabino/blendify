import { render, screen } from '@testing-library/react'
import { blendifyMarkPath } from '@/components/brand/blendify-mark'
import { EDITORIAL_MIX } from '@/components/brand/editorial-music'
import { CreationMethodArt } from '@/components/home/creation-method-art'

describe('CreationMethodArt mix', () => {
  it('ends the convergence in a plain record, not the brand mark', () => {
    const { container } = render(<CreationMethodArt id="mix" />)

    for (const seed of EDITORIAL_MIX.seeds) {
      expect(screen.getByText(seed.name)).toBeVisible()
    }
    expect(container.querySelector(`path[d="${blendifyMarkPath}"]`)).toBeNull()
    expect(container.querySelector('circle.fill-accent')).not.toBeNull()
    expect(container.querySelector('circle.fill-charcoal-950')).toHaveAttribute('r', '8')
    expect(container.querySelector('rect')).toBeNull()
  })
})
