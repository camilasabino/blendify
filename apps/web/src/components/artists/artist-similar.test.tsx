import { render, screen } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { QueryClient, QueryClientProvider } from '@tanstack/react-query'
import { api, type Artist } from '@/lib/api'
import { jsonResponse, stubApi } from '@/test/app-harness'
import { ArtistSimilarSuggestions } from './artist-similar'

const billEvans: Artist = {
  id: 'artist-1',
  name: 'Bill Evans',
  imageUrl: null,
  externalUrl: 'https://open.spotify.com/artist/artist-1',
}

function renderSuggestions(onSelect = vi.fn()) {
  const queryClient = new QueryClient({
    defaultOptions: { queries: { retry: false } },
  })
  render(
    <QueryClientProvider client={queryClient}>
      <ArtistSimilarSuggestions
        selected={[billEvans]}
        max={12}
        onSelect={onSelect}
      />
    </QueryClientProvider>,
  )
}

describe('Last.fm credit on similar-artist suggestions', () => {
  afterEach(() => vi.restoreAllMocks())

  it('credits Last.fm with a link to the seed artist catalogue page', async () => {
    vi.spyOn(api, 'similarArtists').mockResolvedValue({
      artists: [{ name: 'Chet Baker' }],
      hasMore: false,
      source: 'lastfm',
    })
    renderSuggestions()

    await screen.findByRole('button', { name: 'Add Chet Baker' })
    const credit = screen.getByRole('link', { name: /Powered by/ })
    expect(credit).toHaveAttribute(
      'href',
      'https://www.last.fm/music/Bill+Evans',
    )
    expect(credit).toHaveAttribute('target', '_blank')
    expect(credit).toHaveAttribute('rel', 'noopener noreferrer')
  })

  it('gives each suggestion a Last.fm link separate from its add action', async () => {
    vi.spyOn(api, 'similarArtists').mockResolvedValue({
      artists: [{ name: 'Chet Baker' }],
      hasMore: false,
      source: 'lastfm',
    })
    const resolve = vi.spyOn(api, 'resolveArtists')
    renderSuggestions()

    const add = await screen.findByRole('button', { name: 'Add Chet Baker' })
    const view = screen.getByRole('link', {
      name: 'View Chet Baker on Last.fm (opens in a new tab)',
    })
    expect(add).not.toContainElement(view)
    expect(view).toHaveAttribute(
      'href',
      'https://www.last.fm/music/Chet+Baker',
    )

    add.focus()
    await userEvent.tab()
    expect(view).toHaveFocus()
    expect(resolve).not.toHaveBeenCalled()
  })

  it('keeps the credit visible when Last.fm returns nothing', async () => {
    vi.spyOn(api, 'similarArtists').mockResolvedValue({
      artists: [],
      hasMore: false,
      source: 'lastfm',
    })
    renderSuggestions()

    await screen.findByText(
      'No suggestions yet. Try another artist from your list.',
    )
    expect(screen.getByRole('link', { name: /Powered by/ })).toBeVisible()
  })
})

describe('adding a similar-artist suggestion', () => {
  const chetBaker: Artist = {
    id: 'artist-2',
    name: 'Chet Baker',
    imageUrl: null,
  }

  afterEach(() => {
    vi.restoreAllMocks()
    vi.unstubAllGlobals()
  })

  async function addSuggestion(response: {
    artists: Artist[]
    unresolved: string[]
  }) {
    const { calls } = stubApi({
      'GET /api/artists/similar': () =>
        jsonResponse({
          artists: [{ name: 'Chet Baker' }],
          hasMore: false,
          source: 'lastfm',
        }),
      'POST /api/artists/resolve': () => jsonResponse(response),
    })
    const onSelect = vi.fn()
    renderSuggestions(onSelect)
    await userEvent.click(
      await screen.findByRole('button', { name: 'Add Chet Baker' }),
    )
    return { calls, onSelect }
  }

  it('asks the API to resolve the name as a suggestion', async () => {
    const { calls, onSelect } = await addSuggestion({
      artists: [chetBaker],
      unresolved: [],
    })

    await vi.waitFor(() => expect(onSelect).toHaveBeenCalledWith(chetBaker))
    expect(
      calls
        .filter((call) => call.method === 'POST')
        .map((call) => call.body),
    ).toEqual([{ names: ['Chet Baker'], origin: 'suggestion' }])
  })

  it('adds nothing and shows the existing error when the API drops it', async () => {
    const { onSelect } = await addSuggestion({
      artists: [],
      unresolved: ['Chet Baker'],
    })

    expect(await screen.findByRole('alert')).toHaveTextContent(
      'Couldn’t add that artist. Try searching for them instead.',
    )
    expect(onSelect).not.toHaveBeenCalled()
  })
})

describe('homonymous suggestion seeds', () => {
  afterEach(() => vi.restoreAllMocks())

  it('switches between them without requesting the same suggestions again', async () => {
    const similar = vi.spyOn(api, 'similarArtists').mockImplementation(
      async (_name, options) => ({
        artists: [{ name: options?.offset ? 'Paul Bley' : 'Chet Baker' }],
        hasMore: true,
        source: 'lastfm',
      }),
    )
    const queryClient = new QueryClient({
      defaultOptions: { queries: { retry: false } },
    })
    render(
      <QueryClientProvider client={queryClient}>
        <ArtistSimilarSuggestions
          selected={[billEvans, { ...billEvans, id: 'artist-2' }]}
          max={12}
          onSelect={vi.fn()}
        />
      </QueryClientProvider>,
    )
    await screen.findByRole('button', { name: 'Add Chet Baker' })
    await userEvent.click(screen.getByRole('button', { name: 'Show more' }))
    await screen.findByRole('button', { name: 'Add Paul Bley' })

    for (const seed of ['Bill Evans (1)', 'Bill Evans (2)']) {
      await userEvent.click(screen.getByRole('button', { name: seed }))

      expect(
        screen.getByRole('button', { name: 'Add Chet Baker' }),
      ).toBeInTheDocument()
      expect(
        screen.getByRole('button', { name: 'Add Paul Bley' }),
      ).toBeInTheDocument()
    }
    expect(similar).toHaveBeenCalledTimes(2)
  })
})
