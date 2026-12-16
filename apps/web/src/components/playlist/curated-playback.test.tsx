import { useState } from 'react'
import { screen, waitFor, within } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import type { TrackDto } from '@melofuse/contracts'
import { CuratedTracks } from '@/components/playlist/curated-tracks'
import { PlaylistPreview } from '@/components/playlist/playlist-preview'
import { UNCURATED } from '@/components/playlist/track-curation'
import { api, ApiError } from '@/lib/api'
import { renderWithProviders } from '@/test/app-harness'

function track(index: number, name: string): TrackDto {
  return {
    id: `track-${index}`,
    name,
    artistId: `artist-${index}`,
    artistName: `Artist ${index}`,
    durationMs: 180_000,
    popularity: 50,
    uri: `spotify:track:track-${index}`,
  }
}

const tracks = [track(1, 'First song'), track(2, 'Second song'), track(3, 'Third song')]

function CuratedPreview() {
  const [curation, setCuration] = useState(UNCURATED)
  return (
    <CuratedTracks
      tracks={tracks}
      editing={{ curation, canEdit: true, onChange: setCuration }}
    >
      {({ tracks: kept, rowAction }) => (
        <PlaylistPreview mode="full" tracks={kept} rowAction={rowAction} />
      )}
    </CuratedTracks>
  )
}

type User = ReturnType<typeof userEvent.setup>

async function removeSong(user: User, name: string) {
  if (!screen.queryByRole('button', { name: 'Done editing' })) {
    await user.click(screen.getByRole('button', { name: 'Edit songs' }))
  }
  await user.click(screen.getByRole('button', { name: new RegExp(`^Remove ${name} by`) }))
}

function stubDevice() {
  vi.spyOn(api, 'listPlaybackDevices').mockResolvedValue({
    devices: [{ id: 'mac', name: 'Mac', type: 'Computer', isActive: true }],
  })
}

describe('Curated playback on a device', () => {
  afterEach(() => {
    vi.restoreAllMocks()
  })

  it('plays only the kept songs, in order', async () => {
    const play = vi.spyOn(api, 'playOnSpotify').mockResolvedValue({ ok: true })
    stubDevice()
    const user = userEvent.setup()
    renderWithProviders(<CuratedPreview />)

    await removeSong(user, 'Second song')
    await user.click(screen.getByRole('tab', { name: 'Play on a device' }))
    await user.click(screen.getByRole('button', { name: 'Play all' }))

    await waitFor(() => {
      expect(play).toHaveBeenCalledWith({
        uris: ['spotify:track:track-1', 'spotify:track:track-3'],
        deviceId: 'mac',
      })
    })
  })

  it('plays from a song with the rest of the kept sequence', async () => {
    const play = vi.spyOn(api, 'playOnSpotify').mockResolvedValue({ ok: true })
    stubDevice()
    const user = userEvent.setup()
    renderWithProviders(<CuratedPreview />)

    await removeSong(user, 'Second song')
    await user.click(screen.getByRole('button', { name: 'Done editing' }))
    await user.click(screen.getByRole('tab', { name: 'Play on a device' }))
    const list = screen.getByRole('list')
    await user.click(within(list).getByRole('button', { name: /First song/ }))

    await waitFor(() => {
      expect(play).toHaveBeenCalledWith({
        uris: ['spotify:track:track-1', 'spotify:track:track-3'],
        deviceId: 'mac',
      })
    })
  })

  it('does not offer to retry a song that was removed after the failed attempt', async () => {
    const play = vi.spyOn(api, 'playOnSpotify').mockRejectedValue(
      new ApiError('No device', 422, {
        statusCode: 422,
        code: 'NO_ACTIVE_DEVICE',
        message: 'No device',
      }),
    )
    stubDevice()
    const user = userEvent.setup()
    renderWithProviders(<CuratedPreview />)

    await user.click(screen.getByRole('tab', { name: 'Play on a device' }))
    await user.click(within(screen.getByRole('list')).getByRole('button', { name: /Second song/ }))
    await screen.findByRole('button', { name: 'Try again' })

    await removeSong(user, 'Second song')

    expect(screen.queryByRole('button', { name: 'Try again' })).toBeNull()
    expect(play).toHaveBeenCalledTimes(1)
  })

  it('drops the active song on removal without touching remote playback, also after undo', async () => {
    const play = vi.spyOn(api, 'playOnSpotify').mockResolvedValue({ ok: true })
    stubDevice()
    const user = userEvent.setup()
    renderWithProviders(<CuratedPreview />)

    await user.click(screen.getByRole('tab', { name: 'Play on a device' }))
    const row = () =>
      within(screen.getByRole('list'))
        .getByRole('button', { name: /^2.*Second song/ })
        .closest('li')
    await user.click(within(screen.getByRole('list')).getByRole('button', { name: /Second song/ }))
    await waitFor(() => expect(row()).toHaveClass('bg-accent-soft'))

    await removeSong(user, 'Second song')
    await user.click(screen.getByRole('button', { name: /^Undo/ }))

    expect(row()).not.toHaveClass('bg-accent-soft')
    expect(play).toHaveBeenCalledTimes(1)
  })

  it('retries Play all with the current kept songs', async () => {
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
    stubDevice()
    const user = userEvent.setup()
    renderWithProviders(<CuratedPreview />)

    await user.click(screen.getByRole('tab', { name: 'Play on a device' }))
    await user.click(screen.getByRole('button', { name: 'Play all' }))
    await screen.findByRole('button', { name: 'Try again' })
    await removeSong(user, 'Third song')
    await user.click(screen.getByRole('button', { name: 'Try again' }))

    await waitFor(() => {
      expect(play).toHaveBeenLastCalledWith({
        uris: ['spotify:track:track-1', 'spotify:track:track-2'],
        deviceId: 'mac',
      })
    })
  })
})
