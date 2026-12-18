import { render, screen } from '@testing-library/react'
import { LastFmArtistLink } from '@/components/brand/lastfm-link'
import { ProviderCredits } from '@/components/brand/provider-credits'
import { messages, LOCALES } from '@/i18n/messages'
import { useLocaleStore } from '@/i18n/use-locale'
import {
  LASTFM_URL,
  lastFmArtistPageUrl,
  lastFmArtistUrl,
} from '@/lib/lastfm'
import { SpotifyArtwork } from './spotify-artwork'

describe('ProviderCredits', () => {
  afterEach(() => useLocaleStore.getState().setLocale('en'))

  it('credits Spotify with the unmodified full logo and no visible sentence', () => {
    const { container } = render(<ProviderCredits spotify />)

    const logo = screen.getByRole('img', { name: 'Content from Spotify' })
    expect(logo.getAttribute('src')).toMatch(/Full_Logo_White_RGB\.svg$/)
    expect(logo).toHaveAttribute('width', '72')
    expect(logo.getAttribute('class')).not.toMatch(/object-cover|opacity|filter/)
    expect(container).toHaveTextContent('')
    expect(screen.queryByRole('link')).toBeNull()
  })

  it('credits Last.fm as text linking back to last.fm, without a Spotify logo', () => {
    render(<ProviderCredits lastFmHref={LASTFM_URL} />)

    const link = screen.getByRole('link', {
      name: 'Powered by AudioScrobbler and Last.fm (opens in a new tab)',
    })
    expect(link).toHaveAttribute('href', 'https://www.last.fm')
    expect(link).toHaveAttribute('target', '_blank')
    expect(link).toHaveAttribute('rel', 'noopener noreferrer')
    expect(screen.queryByRole('img')).toBeNull()
  })

  it('references the Last.fm API terms next to the credit', () => {
    render(<ProviderCredits lastFmHref={LASTFM_URL} />)

    expect(
      screen.getByRole('link', {
        name: 'Last.fm API terms (opens in a new tab)',
      }),
    ).toHaveAttribute('href', 'https://www.last.fm/api/tos')
  })

  it('links to the Last.fm catalogue page of an artist when given one', () => {
    render(<ProviderCredits lastFmHref={lastFmArtistUrl('Bill Evans')} />)

    expect(
      screen.getByRole('link', { name: /Powered by/ }),
    ).toHaveAttribute(
      'href',
      'https://www.last.fm/music/Bill+Evans',
    )
  })

  it('shows both providers in one row', () => {
    const { container } = render(
      <ProviderCredits spotify lastFmHref={LASTFM_URL} />,
    )

    const row = container.firstElementChild
    expect(row).toContainElement(screen.getByRole('img'))
    for (const link of screen.getAllByRole('link')) {
      expect(row).toContainElement(link)
    }
  })

  it.each(LOCALES)('renders the %s credits', (locale) => {
    useLocaleStore.getState().setLocale(locale)
    render(<ProviderCredits spotify lastFmHref={LASTFM_URL} />)

    expect(
      screen.getByRole('img', { name: messages[locale]['attribution.spotify'] }),
    ).toBeVisible()
    expect(
      screen.getByText(messages[locale]['attribution.lastfm'], { exact: false }),
    ).toBeVisible()
  })

  it.each([
    'http://www.last.fm/music/Chet+Baker',
    'https://www.last.fm.example.com/music/Chet+Baker',
    'https://example.com/music/Chet+Baker',
    'javascript:alert(1)',
    undefined,
  ])('builds the catalogue URL instead of rendering %s', (url) => {
    expect(lastFmArtistPageUrl('Chet Baker', url)).toBe(
      'https://www.last.fm/music/Chet+Baker',
    )
  })

  it('keeps the catalogue URL Last.fm returned', () => {
    render(
      <LastFmArtistLink
        name="Chet Baker"
        url="https://www.last.fm/music/Chet+Baker+Quartet"
      />,
    )

    expect(
      screen.getByRole('link', {
        name: 'View Chet Baker on Last.fm (opens in a new tab)',
      }),
    ).toHaveAttribute(
      'href',
      'https://www.last.fm/music/Chet+Baker+Quartet',
    )
  })

  it('escapes artist names in the catalogue URL', () => {
    expect(lastFmArtistUrl('AC/DC')).toBe('https://www.last.fm/music/AC%2FDC')
    expect(lastFmArtistUrl('   ')).toBe('https://www.last.fm')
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
