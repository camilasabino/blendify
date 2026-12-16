import { screen } from '@testing-library/react'
import type { PlaylistDetail, PlaylistGeneration } from '@blendify/contracts'
import { LibraryRecipePanel } from '@/components/playlist/library-recipe-panel'
import {
  jsonResponse,
  renderWithProviders,
  setAuthState,
  stubApi,
  testUser,
} from '@/test/app-harness'
import { spotifyJazzPlaylist } from '@/test/playlist-fixtures'

const ARTIST_ID = '4Z8W4fKeB5YxbusRsdQVPb'
const TRACK_ID = '4uLU6hMCjMI75M1A2tKUQC'
const ALBUM_IMAGE = 'https://i.scdn.co/image/album'

const shared = {
  version: 2,
  filters: {
    region: null,
    femaleVocals: false,
    releaseRange: null,
    excludeLive: false,
  },
  popularity: 'balanced',
  orderMode: 'random',
  exclusions: { artists: [], tracks: [] },
  targetDurationMinutes: null,
} as const

function renderPanel(generation: PlaylistGeneration) {
  const detail = {
    ...spotifyJazzPlaylist,
    kind: generation.kind,
    hasCover: false,
    generation,
  } as PlaylistDetail
  setAuthState(testUser)
  stubApi({
    [`GET /api/playlists/${detail.id}`]: () => jsonResponse(detail),
  })
  return renderWithProviders(<LibraryRecipePanel playlistId={detail.id} />)
}

describe('LibraryRecipePanel provider presentation', () => {
  afterEach(() => vi.unstubAllGlobals())

  it('links each artist seed by name and credits Spotify once', async () => {
    renderPanel({
      ...shared,
      kind: 'artist_mix',
      tracksPerSeed: 8,
      seeds: [
        { id: ARTIST_ID, name: 'Sade' },
        { id: 'not/an/id', name: 'Unlinkable' },
      ],
    } as unknown as PlaylistGeneration)

    const link = await screen.findByRole('link', { name: 'Open Sade in Spotify' })
    expect(link).toHaveAttribute('href', `https://open.spotify.com/artist/${ARTIST_ID}`)
    expect(link).toHaveAttribute('target', '_blank')
    expect(link).toHaveAttribute('rel', 'noopener noreferrer')
    expect(link).toHaveTextContent('Sade')
    expect(screen.getAllByRole('link')).toHaveLength(1)
    expect(screen.getAllByRole('img', { name: 'Content from Spotify' })).toHaveLength(1)
  })

  it('shows the album artwork of a track seed uncropped and links the track', async () => {
    const { container } = renderPanel({
      ...shared,
      kind: 'discover_track',
      targetTrackCount: 20,
      seed: {
        id: TRACK_ID,
        name: 'So What',
        artistName: 'Miles Davis',
        albumImageUrl: ALBUM_IMAGE,
      },
    } as unknown as PlaylistGeneration)

    const link = await screen.findByRole('link', {
      name: 'Open So What by Miles Davis in Spotify',
    })
    expect(link).toHaveAttribute('href', `https://open.spotify.com/track/${TRACK_ID}`)

    const image = container.querySelector(`img[src="${ALBUM_IMAGE}"]`)
    expect(image).toHaveClass('object-contain', 'rounded-[4px]')
    expect(image).not.toHaveClass('object-cover')
    expect(image?.parentElement).not.toHaveClass('rounded-full')
    expect(screen.getAllByRole('img', { name: 'Content from Spotify' })).toHaveLength(1)
  })

  it('does not credit Spotify or link anything for a genre recipe', async () => {
    renderPanel({
      ...shared,
      kind: 'genre_mix',
      tracksPerSeed: 8,
      seeds: [{ id: 'jazz', name: 'Jazz' }],
    } as unknown as PlaylistGeneration)

    expect((await screen.findAllByText(/Jazz/)).length).toBeGreaterThan(0)
    expect(screen.queryByRole('link')).toBeNull()
    expect(screen.queryByRole('img', { name: 'Content from Spotify' })).toBeNull()
  })
})
