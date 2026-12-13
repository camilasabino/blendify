import { render, screen } from '@testing-library/react'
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
})
