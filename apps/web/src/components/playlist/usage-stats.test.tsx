import { fireEvent, render, screen } from '@testing-library/react'
import { useLocaleStore } from '@/i18n/use-locale'
import { UsageStatsView } from './usage-stats'

const IMAGE_URL = 'https://i.scdn.co/image/sade'
const ARTIST_IMAGE = 'img:not([alt="Content from Spotify"])'

function statsWithArtist(artist: {
  seedKey: string
  name: string
  useCount?: number
}) {
  return {
    artistMixCount: 2,
    genreMixCount: 0,
    uniqueArtists: 1,
    uniqueGenres: 0,
    topArtists: [
      {
        seedKey: artist.seedKey,
        name: artist.name,
        useCount: artist.useCount ?? 2,
        lastUsedAt: '2026-09-25T00:00:00.000Z',
      },
    ],
    topGenres: [],
  }
}

describe('UsageStatsView', () => {
  it('renders the artist photo when one is available', () => {
    const { container } = render(
      <UsageStatsView
        stats={statsWithArtist({ seedKey: 'artist-1', name: 'Sade' })}
        artistImages={{ 'artist-1': IMAGE_URL }}
      />,
    )

    expect(screen.getByText('Sade')).toBeVisible()
    expect(container.querySelector('img')).toHaveAttribute('src', IMAGE_URL)
  })

  it('falls back to the generic icon when there is no image', () => {
    const { container } = render(
      <UsageStatsView
        stats={statsWithArtist({ seedKey: 'artist-1', name: 'Sade' })}
      />,
    )

    expect(container.querySelector(ARTIST_IMAGE)).toBeNull()
  })

  it('falls back to the generic icon when the artist photo fails to load', () => {
    const { container } = render(
      <UsageStatsView
        stats={statsWithArtist({ seedKey: 'artist-1', name: 'Sade' })}
        artistImages={{ 'artist-1': IMAGE_URL }}
      />,
    )

    const img = container.querySelector(ARTIST_IMAGE)
    expect(img).not.toBeNull()
    fireEvent.error(img as HTMLImageElement)

    expect(container.querySelector(ARTIST_IMAGE)).toBeNull()
  })

  it('credits Spotify as the source of the artist details', () => {
    render(
      <UsageStatsView
        stats={statsWithArtist({ seedKey: 'artist1', name: 'Sade' })}
        artistImages={{ artist1: IMAGE_URL }}
      />,
    )

    expect(screen.getAllByRole('img', { name: 'Content from Spotify' })).toHaveLength(1)
  })

  it('links the artist name to the provider profile once, leaving the photo unlinked', () => {
    const { container } = render(
      <UsageStatsView
        stats={statsWithArtist({ seedKey: 'artist1', name: 'Sade' })}
        artistImages={{ artist1: IMAGE_URL }}
        artistUrls={{ artist1: 'https://open.spotify.com/artist/provider-url' }}
      />,
    )

    const link = screen.getByRole('link', { name: 'Open Sade in Spotify' })

    expect(link).toHaveTextContent('Sade')
    expect(link).toHaveAttribute(
      'href',
      'https://open.spotify.com/artist/provider-url',
    )
    expect(link).toHaveAttribute('target', '_blank')
    expect(link).toHaveAttribute('rel', 'noopener noreferrer')
    expect(container.querySelector(ARTIST_IMAGE)?.closest('a')).toBeNull()
  })

  it('builds the canonical profile link from the stable id when the API sent none', () => {
    render(
      <UsageStatsView
        stats={statsWithArtist({
          seedKey: '4Z8W4fKeB5YxbusRsdQVPb',
          name: 'Sade',
        })}
      />,
    )

    expect(
      screen.getByRole('link', { name: 'Open Sade in Spotify' }),
    ).toHaveAttribute(
      'href',
      'https://open.spotify.com/artist/4Z8W4fKeB5YxbusRsdQVPb',
    )
  })

  it.each([
    'javascript:alert(1)',
    'http://open.spotify.com/artist/x',
    'https://evil.example/artist/x',
  ])('ignores the unsafe provider URL %s', (unsafe) => {
    render(
      <UsageStatsView
        stats={statsWithArtist({ seedKey: 'artist1', name: 'Sade' })}
        artistUrls={{ artist1: unsafe }}
      />,
    )

    expect(
      screen.getByRole('link', { name: 'Open Sade in Spotify' }),
    ).toHaveAttribute('href', 'https://open.spotify.com/artist/artist1')
  })

  it('does not link an artist whose id is not a Spotify identifier', () => {
    render(
      <UsageStatsView
        stats={statsWithArtist({ seedKey: '../evil?x=1', name: 'Sade' })}
      />,
    )

    expect(screen.queryByRole('link')).toBeNull()
    expect(screen.getByText('Sade')).toBeVisible()
  })

  it('shows top genres with their localized label', () => {
    useLocaleStore.getState().setLocale('es')
    const stats = {
      ...statsWithArtist({ seedKey: 'artist1', name: 'Sade' }),
      topGenres: [
        {
          seedKey: 'ballad',
          name: 'Ballad',
          useCount: 3,
          lastUsedAt: '2026-09-25T00:00:00.000Z',
        },
      ],
    }

    render(<UsageStatsView stats={stats} />)

    expect(screen.getByText('Balada')).toBeVisible()
    expect(screen.queryByText('Ballad')).not.toBeInTheDocument()
    useLocaleStore.getState().setLocale('en')
  })

  it('fills ranking bars with the accent amber token over a neutral track', () => {
    const { container } = render(
      <UsageStatsView
        stats={statsWithArtist({
          seedKey: 'artist-1',
          name: 'Sade',
          useCount: 4,
        })}
      />,
    )

    const track = container.querySelector('.bg-track')
    const fill = track?.querySelector('.bg-accent')
    expect(track).not.toBeNull()
    expect(fill).not.toBeNull()
    expect(fill).toHaveStyle({ width: '100%' })
  })
})
