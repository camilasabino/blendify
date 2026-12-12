import { render, screen } from '@testing-library/react'
import { SpotifyArtwork } from './spotify-artwork'
import { SpotifyAttribution } from './spotify-attribution'

describe('SpotifyAttribution', () => {
  it('pairs the source text with the unmodified full logo', () => {
    render(<SpotifyAttribution label="Track details from" />)

    const logo = screen.getByRole('img', { name: 'Spotify' })
    expect(screen.getByText('Track details from')).toBeVisible()
    expect(logo.getAttribute('src')).toMatch(/Full_Logo_White_RGB\.svg$/)
    expect(Number(logo.getAttribute('width'))).toBeGreaterThanOrEqual(70)
    expect(logo.getAttribute('class')).not.toMatch(/object-cover|opacity|filter/)
  })
})

describe('SpotifyArtwork', () => {
  it('shows album and playlist artwork whole, square and with the documented radius', () => {
    render(<SpotifyArtwork src="https://i.scdn.co/image/a" className="size-9" />)

    const image = document.querySelector('img') as HTMLImageElement
    expect(image).toHaveClass('aspect-square', 'object-contain', 'rounded-[4px]', 'lg:rounded-[8px]')
    expect(image).not.toHaveClass('object-cover')
    expect(image).toHaveAttribute('alt', '')
  })

  it('keeps the circular mask only for artist photos', () => {
    render(<SpotifyArtwork src="https://i.scdn.co/image/a" shape="circle" />)

    const image = document.querySelector('img') as HTMLImageElement
    expect(image).toHaveClass('rounded-full', 'object-cover')
  })
})
