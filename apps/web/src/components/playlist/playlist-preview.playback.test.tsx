import { render, screen, waitFor, within } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { QueryClient, QueryClientProvider } from '@tanstack/react-query'
import type { TrackDto } from '@blendify/contracts'
import { api, ApiError } from '@/lib/api'
import { PlaylistPreview } from '@/components/playlist/playlist-preview'

const tracks: TrackDto[] = [
  {
    id: 'track-1',
    name: 'First song',
    artistId: 'artist-1',
    artistName: 'First artist',
    durationMs: 180_000,
    popularity: 50,
    uri: 'spotify:track:track-1',
  },
  {
    id: 'track-2',
    name: 'Second song',
    artistId: 'artist-2',
    artistName: 'Second artist',
    durationMs: 200_000,
    popularity: 40,
    uri: 'spotify:track:track-2',
  },
]

function renderPreview(
  props: {
    tracks?: TrackDto[]
    spotifyId?: string | null
    spotifyUrl?: string | null
  } = {},
) {
  const queryClient = new QueryClient({
    defaultOptions: { queries: { retry: false } },
  })
  render(
    <QueryClientProvider client={queryClient}>
      <PlaylistPreview
        tracks={props.tracks ?? tracks}
        spotifyId={props.spotifyId}
        spotifyUrl={props.spotifyUrl}
      />
    </QueryClientProvider>,
  )
}

async function openDeviceMode(user: ReturnType<typeof userEvent.setup>) {
  await user.click(screen.getByRole('tab', { name: 'Play on a device' }))
}

describe('PlaylistPreview Connect playback', () => {
  afterEach(() => {
    vi.restoreAllMocks()
  })

  it('plays without opening Spotify web or native links', async () => {
    const play = vi.spyOn(api, 'playOnSpotify').mockResolvedValue({ ok: true })
    vi.spyOn(api, 'listPlaybackDevices').mockResolvedValue({
      devices: [{ id: 'mac', name: 'Mac', type: 'Computer', isActive: true }],
    })
    const anchorClick = vi.spyOn(HTMLAnchorElement.prototype, 'click')
    const user = userEvent.setup()
    renderPreview({ spotifyId: 'playlist1' })

    await openDeviceMode(user)
    await user.click(screen.getByRole('button', { name: 'Play all' }))

    await waitFor(() => {
      expect(play).toHaveBeenCalledWith({
        contextUri: 'spotify:playlist:playlist1',
        deviceId: 'mac',
      })
    })
    expect(anchorClick).not.toHaveBeenCalled()
    expect(
      screen.queryByRole('link', { name: /^Open in Spotify/i }),
    ).not.toBeInTheDocument()
  })

  it('opens Spotify only through an explicit HTTPS link', async () => {
    vi.spyOn(api, 'playOnSpotify').mockRejectedValue(
      new ApiError('No device', 422, {
        statusCode: 422,
        code: 'NO_ACTIVE_DEVICE',
        message: 'No device',
      }),
    )
    vi.spyOn(api, 'listPlaybackDevices').mockResolvedValue({
      devices: [{ id: 'mac', name: 'Mac', type: 'Computer', isActive: true }],
    })
    const user = userEvent.setup()
    renderPreview({ spotifyId: 'playlist1' })

    await openDeviceMode(user)
    await user.click(screen.getByRole('button', { name: 'Play all' }))

    const openLink = await screen.findByRole('link', {
      name: /Open in Spotify/i,
    })
    expect(openLink).toHaveAttribute(
      'href',
      'https://open.spotify.com/playlist/playlist1',
    )
    expect(openLink).toHaveAttribute('target', '_blank')
  })

  it('plays the full unpublished sequence with uris', async () => {
    const play = vi.spyOn(api, 'playOnSpotify').mockResolvedValue({ ok: true })
    vi.spyOn(api, 'listPlaybackDevices').mockResolvedValue({
      devices: [{ id: 'mac', name: 'Mac', type: 'Computer', isActive: true }],
    })
    const user = userEvent.setup()
    renderPreview()

    await openDeviceMode(user)
    await user.click(screen.getByRole('button', { name: 'Play all' }))

    await waitFor(() => {
      expect(play).toHaveBeenCalledWith({
        uris: ['spotify:track:track-1', 'spotify:track:track-2'],
        deviceId: 'mac',
      })
    })
  })

  it('plays from a selected unpublished track with the remaining sequence', async () => {
    const play = vi.spyOn(api, 'playOnSpotify').mockResolvedValue({ ok: true })
    vi.spyOn(api, 'listPlaybackDevices').mockResolvedValue({
      devices: [{ id: 'mac', name: 'Mac', type: 'Computer', isActive: true }],
    })
    const user = userEvent.setup()
    renderPreview()

    await openDeviceMode(user)
    const list = screen.getByRole('list')
    await user.click(within(list).getByRole('button', { name: /Second song/i }))

    await waitFor(() => {
      expect(play).toHaveBeenCalledWith({
        uris: ['spotify:track:track-2'],
        deviceId: 'mac',
      })
    })
  })

  it('plays a published playlist track with context and offset', async () => {
    const play = vi.spyOn(api, 'playOnSpotify').mockResolvedValue({ ok: true })
    vi.spyOn(api, 'listPlaybackDevices').mockResolvedValue({
      devices: [{ id: 'mac', name: 'Mac', type: 'Computer', isActive: true }],
    })
    const user = userEvent.setup()
    renderPreview({ spotifyId: 'playlist1' })

    await openDeviceMode(user)
    const list = screen.getByRole('list')
    await user.click(within(list).getByRole('button', { name: /Second song/i }))

    await waitFor(() => {
      expect(play).toHaveBeenCalledWith({
        contextUri: 'spotify:playlist:playlist1',
        offsetUri: 'spotify:track:track-2',
        deviceId: 'mac',
      })
    })
  })

  it('requires an explicit device when several are available without an active one', async () => {
    const play = vi.spyOn(api, 'playOnSpotify').mockResolvedValue({ ok: true })
    vi.spyOn(api, 'listPlaybackDevices').mockResolvedValue({
      devices: [
        { id: 'mac', name: 'Mac', type: 'Computer', isActive: false },
        { id: 'phone', name: 'Phone', type: 'Smartphone', isActive: false },
      ],
    })
    const user = userEvent.setup()
    renderPreview()

    await openDeviceMode(user)
    expect(screen.getByText('Choose a device before playing.')).toBeVisible()
    expect(screen.getByRole('button', { name: 'Play all' })).toBeDisabled()

    await user.selectOptions(screen.getByLabelText('Device'), 'phone')
    await user.click(screen.getByRole('button', { name: 'Play all' }))

    await waitFor(() => {
      expect(play).toHaveBeenCalledWith({
        uris: ['spotify:track:track-1', 'spotify:track:track-2'],
        deviceId: 'phone',
      })
    })
  })

  it('auto-selects a single active device', async () => {
    const play = vi.spyOn(api, 'playOnSpotify').mockResolvedValue({ ok: true })
    vi.spyOn(api, 'listPlaybackDevices').mockResolvedValue({
      devices: [
        { id: 'mac', name: 'Mac', type: 'Computer', isActive: true },
        { id: 'phone', name: 'Phone', type: 'Smartphone', isActive: false },
      ],
    })
    const user = userEvent.setup()
    renderPreview()

    await openDeviceMode(user)
    expect(screen.getByText('Playing to Mac.')).toBeVisible()
    await user.click(screen.getByRole('button', { name: 'Play all' }))

    await waitFor(() => {
      expect(play).toHaveBeenCalledWith(
        expect.objectContaining({ deviceId: 'mac' }),
      )
    })
  })

  it('distinguishes a device query error from an empty list', async () => {
    vi.spyOn(api, 'listPlaybackDevices').mockRejectedValue(
      new ApiError('boom', 500, {
        statusCode: 500,
        code: 'PLAYBACK_FAILED',
        message: 'boom',
      }),
    )
    const user = userEvent.setup()
    renderPreview()

    await openDeviceMode(user)
    expect(
      await screen.findByText(/Couldn’t load Spotify devices/i),
    ).toBeVisible()
    expect(screen.queryByText(/No compatible Spotify devices/i)).toBeNull()
  })

  it('shows empty-device recovery without starting playback', async () => {
    const play = vi.spyOn(api, 'playOnSpotify').mockResolvedValue({ ok: true })
    vi.spyOn(api, 'listPlaybackDevices').mockResolvedValue({ devices: [] })
    const user = userEvent.setup()
    renderPreview({ spotifyId: 'playlist1' })

    await openDeviceMode(user)
    expect(
      await screen.findByText(/No compatible Spotify devices found/i),
    ).toBeVisible()
    const openLink = screen.getByRole('link', { name: /Open in Spotify/i })
    expect(openLink).toHaveAttribute(
      'href',
      'https://open.spotify.com/playlist/playlist1',
    )
    expect(play).not.toHaveBeenCalled()
  })

  it('retries play without opening Spotify', async () => {
    const play = vi
      .spyOn(api, 'playOnSpotify')
      .mockRejectedValueOnce(
        new ApiError('No device', 422, {
          statusCode: 422,
          code: 'NO_ACTIVE_DEVICE',
          message: 'No device',
        }),
      )
      .mockResolvedValueOnce({ ok: true })
    vi.spyOn(api, 'listPlaybackDevices').mockResolvedValue({
      devices: [{ id: 'mac', name: 'Mac', type: 'Computer', isActive: true }],
    })
    const anchorClick = vi.spyOn(HTMLAnchorElement.prototype, 'click')
    const user = userEvent.setup()
    renderPreview({ spotifyId: 'playlist1' })

    await openDeviceMode(user)
    await user.click(screen.getByRole('button', { name: 'Play all' }))
    await screen.findByRole('button', { name: 'Try again' })
    const clicksBeforeRetry = anchorClick.mock.calls.length
    await user.click(screen.getByRole('button', { name: 'Try again' }))

    await waitFor(() => {
      expect(play).toHaveBeenCalledTimes(2)
    })
    expect(anchorClick.mock.calls.length).toBe(clicksBeforeRetry)
  })

  it('does not start playback when switching listen modes', async () => {
    const play = vi.spyOn(api, 'playOnSpotify').mockResolvedValue({ ok: true })
    vi.spyOn(api, 'listPlaybackDevices').mockResolvedValue({
      devices: [{ id: 'mac', name: 'Mac', type: 'Computer', isActive: true }],
    })
    const user = userEvent.setup()
    renderPreview()

    await openDeviceMode(user)
    await user.click(screen.getByRole('tab', { name: 'Listen here' }))
    await openDeviceMode(user)

    expect(play).not.toHaveBeenCalled()
  })
})
