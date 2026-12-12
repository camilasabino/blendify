import { render, screen, within } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { QueryClient, QueryClientProvider } from '@tanstack/react-query'
import type { TrackDto } from '@blendify/contracts'
import { api } from '@/lib/api'
import { TrackSearch } from './track-search'

const soWhat: TrackDto = {
  id: 'track-1',
  name: 'So What',
  artistId: 'artist-1',
  artistName: 'Miles Davis',
  durationMs: 562_000,
  popularity: 0,
  uri: 'spotify:track:track-1',
  albumImageUrl: 'https://i.scdn.co/image/kind-of-blue',
  artists: [{ id: 'artist-1', name: 'Miles Davis' }],
  externalUrl: 'https://open.spotify.com/track/track-1',
}

describe('TrackSearch Spotify link-back', () => {
  afterEach(() => vi.restoreAllMocks())

  it('links each track result to the track on Spotify without selecting it', async () => {
    vi.spyOn(api, 'searchTracks').mockResolvedValue({ tracks: [soWhat] })
    const onSelect = vi.fn()
    const user = userEvent.setup()
    render(
      <QueryClientProvider
        client={new QueryClient({ defaultOptions: { queries: { retry: false } } })}
      >
        <label htmlFor="track-search">Track</label>
        <TrackSearch inputId="track-search" selectedIds={new Set()} onSelect={onSelect} />
      </QueryClientProvider>,
    )

    await user.type(screen.getByRole('combobox', { name: 'Track' }), 'so what')
    const option = await screen.findByRole('option', { name: /So What/ })
    const link = screen.getByRole('link', {
      name: 'Open So What by Miles Davis in Spotify',
    })

    expect(link).toHaveAttribute('href', soWhat.externalUrl)
    expect(option).not.toContainElement(link)
    await user.click(link)
    expect(onSelect).not.toHaveBeenCalled()
  })
})

describe('TrackSearch metadata fidelity', () => {
  afterEach(() => vi.restoreAllMocks())

  async function search(tracks: TrackDto[]) {
    vi.spyOn(api, 'searchTracks').mockResolvedValue({ tracks })
    const user = userEvent.setup()
    render(
      <QueryClientProvider
        client={new QueryClient({ defaultOptions: { queries: { retry: false } } })}
      >
        <label htmlFor="track-search">Track</label>
        <TrackSearch inputId="track-search" selectedIds={new Set()} onSelect={vi.fn()} />
      </QueryClientProvider>,
    )
    await user.type(screen.getByRole('combobox', { name: 'Track' }), 'stay')
    await screen.findByRole('listbox')
  }

  it('lists every credited artist in the provider order and flags explicit tracks', async () => {
    await search([
      {
        ...soWhat,
        id: 'stay',
        name: 'Stay',
        artistId: 'kid',
        artistName: 'The Kid LAROI',
        artists: [
          { id: 'kid', name: 'The Kid LAROI' },
          { id: 'bieber', name: 'Justin Bieber' },
        ],
        explicit: true,
      },
      { ...soWhat, id: 'clean', name: 'Clean', explicit: false },
      { ...soWhat, id: 'unknown', name: 'Unknown' },
    ])

    const [first, second, third] = screen.getAllByRole('option')
    expect(first).toHaveTextContent('The Kid LAROI, Justin Bieber')
    expect(within(first).getByRole('img', { name: 'Explicit content' })).toBeVisible()
    expect(within(second).queryByRole('img', { name: 'Explicit content' })).toBeNull()
    expect(within(third).queryByRole('img', { name: 'Explicit content' })).toBeNull()
  })

  it('shows the album artwork whole and credits Spotify for the results', async () => {
    await search([soWhat])

    const artwork = document.querySelector(
      `img[src="${soWhat.albumImageUrl}"]`,
    ) as HTMLImageElement
    expect(artwork).toHaveClass('object-contain', 'rounded-[4px]', 'lg:rounded-[8px]')
    expect(screen.getByText('Search results from')).toBeVisible()
    expect(screen.getByRole('img', { name: 'Spotify' })).toBeVisible()
    expect(within(screen.getByRole('listbox')).queryByText('Search results from')).toBeNull()
  })
})
