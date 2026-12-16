import { render, screen } from '@testing-library/react'
import { melofuseIsotypeCuts } from '@/components/brand/melofuse-isotype'
import { EDITORIAL_MIX } from '@/components/brand/editorial-music'
import { LandingHeroArt } from '@/components/landing/landing-hero-art'

describe('LandingHeroArt', () => {
  it('renders the editorial tracklist as plain text with a non-affiliation caption', () => {
    render(<LandingHeroArt />)

    for (const track of EDITORIAL_MIX.tracks) {
      expect(screen.getByText(track.title, { selector: 'span' })).toBeInTheDocument()
    }
    expect(screen.getByText(/Not affiliated with the artists named/)).toBeVisible()
  })

  it('hides the decorative composition from assistive technology', () => {
    const { container } = render(<LandingHeroArt />)

    expect(container.querySelector('[aria-hidden="true"]')).not.toBeNull()
    expect(container.querySelector('img')).toBeNull()
  })

  it('matches six ring pairs to the artist indicators, in one repeating sequence', () => {
    const { container } = render(<LandingHeroArt />)
    const palette = ['var(--color-accent)', 'var(--color-ink)', 'var(--color-amber-muted)']
    const pairs = [...container.querySelectorAll('svg g[stroke]')]
    const indicators = [...container.querySelectorAll<HTMLElement>('ol li span.w-0\\.75')]

    expect(pairs.map((pair) => pair.getAttribute('stroke'))).toEqual([...palette, ...palette])
    for (const pair of pairs) {
      expect(pair.querySelectorAll('circle')).toHaveLength(2)
    }
    expect(indicators.map((bar) => bar.style.backgroundColor)).toEqual([...palette, ...palette])
  })

  it('puts the master-cut isotype on the amber record label', () => {
    const { container } = render(<LandingHeroArt />)
    const mark = container.querySelector('path')

    expect(mark).toHaveAttribute('d', melofuseIsotypeCuts.master.path)
    expect(mark).toHaveClass('fill-charcoal-950')
    expect(container.querySelector('circle.fill-accent')).not.toBeNull()
    expect(container.querySelector('rect')).toBeNull()
  })
})
