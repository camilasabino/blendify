import { render, screen, within } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { QueryClient, QueryClientProvider } from '@tanstack/react-query'
import type { AiRefinementDiffDto, TrackDto } from '@blendify/contracts'
import { AiRefinementDiff } from '@/components/ai/ai-refinement-diff'
import { InPagePlaylistPlayer } from '@/components/playlist/in-page-playlist-player'
import { GeneratedTrackList } from '@/components/playlist/generated-track-list'
import PlaylistDetail from '@/components/playlist/playlist-detail'
import { PlaylistPreview } from '@/components/playlist/playlist-preview'
import { useLocaleStore } from '@/i18n/use-locale'
import { api } from '@/lib/api'

const TRACK_ID = '4uLU6hMCjMI75M1A2tKUQC'

const collaboration: TrackDto = {
  id: TRACK_ID,
  name: 'Mercy (Live at Abbey Road)',
  artistId: 'duffy',
  artistName: 'Duffy',
  artists: [
    { id: 'lead', name: 'Lead' },
    { id: 'duffy', name: 'Duffy' },
    { id: 'third', name: 'Third' },
  ],
  albumName: 'Rockferry (Deluxe)',
  durationMs: 200_000,
  popularity: 10,
  uri: `spotify:track:${TRACK_ID}`,
  externalUrl: `https://open.spotify.com/track/${TRACK_ID}`,
  explicit: true,
}

const clean: TrackDto = {
  ...collaboration,
  id: '5uLU6hMCjMI75M1A2tKUQD',
  name: 'Clean song',
  uri: 'spotify:track:5uLU6hMCjMI75M1A2tKUQD',
  externalUrl: undefined,
  explicit: false,
}

const unreported: TrackDto = {
  ...clean,
  id: '6uLU6hMCjMI75M1A2tKUQE',
  name: 'Unclassified song',
  uri: 'spotify:track:6uLU6hMCjMI75M1A2tKUQE',
  explicit: undefined,
}

function withQueries(node: React.ReactNode) {
  vi.spyOn(api, 'listPlaybackDevices').mockResolvedValue({ devices: [] })
  return (
    <QueryClientProvider
      client={new QueryClient({ defaultOptions: { queries: { retry: false } } })}
    >
      {node}
    </QueryClientProvider>
  )
}

function expectNoNestedInteractives(root: HTMLElement) {
  for (const interactive of root.querySelectorAll('a, button')) {
    expect(interactive.parentElement?.closest('a, button')).toBeNull()
  }
}

afterEach(() => {
  vi.restoreAllMocks()
  useLocaleStore.getState().setLocale('en')
})

describe('GeneratedTrackList', () => {
  it('shows every credited artist in the provider order and the unmodified title', () => {
    render(<GeneratedTrackList tracks={[collaboration]} />)

    expect(screen.getByText('Mercy (Live at Abbey Road)')).toBeVisible()
    expect(
      screen.getByText('Lead, Duffy, Third · Rockferry (Deluxe)'),
    ).toBeVisible()
  })

  it('marks only explicit tracks and never reports unknown classifications as clean', () => {
    render(<GeneratedTrackList tracks={[collaboration, clean, unreported]} />)

    const rows = screen.getAllByRole('listitem')
    expect(within(rows[0]).getByRole('img', { name: 'Explicit content' })).toBeVisible()
    expect(within(rows[1]).queryByRole('img')).toBeNull()
    expect(within(rows[2]).queryByRole('img')).toBeNull()
  })

  it('links every track to Spotify, building the canonical URL from the id when needed', () => {
    render(<GeneratedTrackList tracks={[collaboration, clean]} />)

    const links = screen.getAllByRole('link')
    expect(links[0]).toHaveAttribute('href', collaboration.externalUrl)
    expect(links[1]).toHaveAttribute(
      'href',
      'https://open.spotify.com/track/5uLU6hMCjMI75M1A2tKUQD',
    )
    expect(links[1]).toHaveAccessibleName(
      'Open Clean song by Lead, Duffy, Third in Spotify',
    )
  })

  it('does not trust a provider URL outside open.spotify.com', () => {
    render(
      <GeneratedTrackList
        tracks={[{ ...collaboration, externalUrl: 'javascript:alert(1)' }]}
      />,
    )

    expect(screen.getByRole('link')).toHaveAttribute(
      'href',
      `https://open.spotify.com/track/${TRACK_ID}`,
    )
  })

  it('omits the link of a track without a usable identifier', () => {
    render(
      <GeneratedTrackList
        tracks={[{ ...clean, id: 'not/an/id', externalUrl: undefined }]}
      />,
    )

    expect(screen.queryByRole('link')).toBeNull()
  })

  it('localizes the explicit label', () => {
    useLocaleStore.getState().setLocale('pt')
    render(<GeneratedTrackList tracks={[collaboration]} />)

    expect(screen.getByRole('img', { name: 'Conteúdo explícito' })).toBeVisible()
  })
})

describe('InPagePlaylistPlayer track list', () => {
  it('links each row beside, not inside, the select button', async () => {
    const user = userEvent.setup()
    const { container } = render(
      <InPagePlaylistPlayer tracks={[collaboration, clean]} spotifyId="pl1" />,
    )

    const list = within(screen.getByRole('list'))
    expect(list.getAllByRole('link')).toHaveLength(2)
    expectNoNestedInteractives(container)
    expect(
      list.getAllByText('Lead, Duffy, Third · Rockferry (Deluxe)'),
    ).toHaveLength(2)
    expect(list.getByRole('img', { name: 'Explicit content' })).toBeVisible()

    await user.click(list.getAllByRole('link')[1])
    expect(container.querySelector('iframe')?.getAttribute('src')).toContain(
      `/embed/track/${TRACK_ID}`,
    )
  })
})

describe('PlaylistPreview device track list', () => {
  it('lets the user open each track without starting playback', async () => {
    const play = vi.spyOn(api, 'playOnSpotify').mockResolvedValue({ ok: true })
    const user = userEvent.setup()
    const { container } = render(
      withQueries(<PlaylistPreview tracks={[collaboration, clean]} />),
    )

    const links = screen.getAllByRole('link')
    expect(links).toHaveLength(2)
    expect(links[0]).toHaveAttribute('href', collaboration.externalUrl)
    expectNoNestedInteractives(container)
    expect(
      screen.getAllByText('Lead, Duffy, Third · Rockferry (Deluxe)'),
    ).toHaveLength(2)
    expect(screen.getByRole('img', { name: 'Explicit content' })).toBeVisible()

    await user.click(links[0])
    expect(play).not.toHaveBeenCalled()
  })

  it('ignores an unsafe playlist URL when opening Spotify', async () => {
    vi.spyOn(api, 'playOnSpotify').mockRejectedValue(new Error('offline'))
    const clicked: string[] = []
    const click = vi
      .spyOn(HTMLAnchorElement.prototype, 'click')
      .mockImplementation(function (this: HTMLAnchorElement) {
        clicked.push(this.href)
      })
    const user = userEvent.setup()
    render(
      withQueries(
        <PlaylistPreview
          tracks={[clean]}
          spotifyId="pl1"
          spotifyUrl="javascript:alert(1)"
        />,
      ),
    )

    await user.click(screen.getByRole('tab', { name: 'Play on a device' }))
    await user.click(screen.getByRole('button', { name: 'Play all' }))

    expect(click).toHaveBeenCalled()
    expect(clicked.some((href) => href.startsWith('javascript:'))).toBe(false)
    expect(clicked).toContain('https://open.spotify.com/playlist/pl1')
  })
})

describe('Library playlist detail', () => {
  it('attributes the track details to Spotify', () => {
    render(
      withQueries(
        <PlaylistDetail
          playlist={{ spotifyId: 'pl1', spotifyUrl: null, tracks: [collaboration] }}
        />,
      ),
    )

    expect(screen.getByText('Track details from')).toBeVisible()
    expect(screen.getByRole('img', { name: 'Spotify' })).toBeVisible()
  })
})

describe('AiRefinementDiff track changes', () => {
  const diff: AiRefinementDiffDto = {
    tracks: {
      added: [{ trackId: collaboration.id, position: 1 }],
      removed: [{ trackId: clean.id, position: 2 }],
      moved: [],
      retainedCount: 0,
      replacedCount: 1,
      before: { trackCount: 1, durationMs: 200_000 },
      after: { trackCount: 1, durationMs: 200_000 },
    },
    intent: [],
    preservedPositions: [],
  }

  it('credits Spotify, links proposed and removed tracks and flags explicit ones', () => {
    const { container } = render(
      <AiRefinementDiff
        diff={diff}
        currentTracks={[clean]}
        proposedTracks={[collaboration]}
        isMoodNotApplied={false}
      />,
    )
    const details = container.querySelector('details') as HTMLDetailsElement
    details.open = true

    const links = within(details).getAllByRole('link')
    expect(links.map((link) => link.getAttribute('href'))).toEqual([
      collaboration.externalUrl,
      'https://open.spotify.com/track/5uLU6hMCjMI75M1A2tKUQD',
    ])
    expect(within(details).getAllByText('Lead, Duffy, Third')).toHaveLength(2)
    expect(within(details).getAllByRole('img', { name: 'Explicit content' })).toHaveLength(1)
    expect(within(details).getByText('Track details from')).toBeVisible()
    expect(within(details).getByRole('img', { name: 'Spotify' })).toBeVisible()
  })
})
