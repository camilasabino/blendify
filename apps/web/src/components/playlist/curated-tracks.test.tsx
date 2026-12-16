import { act, screen } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import type { TrackDto } from '@blendify/contracts'
import { CuratedTracks, type TrackEditing } from '@/components/playlist/curated-tracks'
import { GeneratedTrackList } from '@/components/playlist/generated-track-list'
import { useLocaleStore } from '@/i18n/use-locale'
import { renderWithProviders } from '@/test/app-harness'

function track(index: number): TrackDto {
  return {
    id: `track-${index}`,
    name: `Song ${index}`,
    artistId: `artist-${index}`,
    artistName: `Artist ${index}`,
    durationMs: 180_000,
    popularity: 50,
    uri: `spotify:track:track-${index}`,
  }
}

const tracks = [track(1), track(2)]

function renderList(editing: TrackEditing | null) {
  return renderWithProviders(
    <CuratedTracks tracks={tracks} editing={editing}>
      {({ tracks: kept, rowAction }) => (
        <GeneratedTrackList tracks={kept} rowAction={rowAction} />
      )}
    </CuratedTracks>,
  )
}

afterEach(() => {
  useLocaleStore.getState().setLocale('en')
})

describe('CuratedTracks', () => {
  it('shows the kept songs without edit controls when editing is unavailable', () => {
    renderList({
      curation: { removed: [{ position: 1, trackId: 'track-1' }] },
      canEdit: false,
      onChange: vi.fn(),
    })

    expect(screen.queryByText('Song 1')).toBeNull()
    expect(screen.getByText('Song 2')).toBeVisible()
    expect(screen.queryByRole('button', { name: 'Edit songs' })).toBeNull()
    expect(screen.queryByRole('button', { name: 'Restore all' })).toBeNull()
  })

  it('leaves the list untouched without an editing context', () => {
    renderList(null)

    expect(screen.getByText('Song 1')).toBeVisible()
    expect(screen.queryByRole('button', { name: 'Edit songs' })).toBeNull()
  })

  it('reports removals by occurrence and leaves edit mode on request', async () => {
    const onChange = vi.fn()
    const user = userEvent.setup()
    renderList({ curation: { removed: [] }, canEdit: true, onChange })

    await user.click(screen.getByRole('button', { name: 'Edit songs' }))
    await user.click(screen.getByRole('button', { name: 'Remove Song 1 by Artist 1' }))
    expect(onChange).toHaveBeenCalledWith({ removed: [{ position: 1, trackId: 'track-1' }] })

    await user.click(screen.getByRole('button', { name: 'Done editing' }))
    expect(screen.queryByRole('button', { name: /^Remove / })).toBeNull()
    expect(screen.getByRole('button', { name: 'Edit songs' })).toHaveFocus()
  })

  it.each([
    ['es', 'Editar canciones', 'Terminar edición', 'Restaurar todo'],
    ['pt', 'Editar músicas', 'Concluir edição', 'Restaurar tudo'],
  ] as const)('is localized in %s', async (locale, edit, done, restore) => {
    const user = userEvent.setup()
    renderList({
      curation: { removed: [{ position: 2, trackId: 'track-2' }] },
      canEdit: true,
      onChange: vi.fn(),
    })
    act(() => useLocaleStore.getState().setLocale(locale))

    await user.click(screen.getByRole('button', { name: edit }))
    expect(screen.getByRole('button', { name: done })).toBeVisible()
    expect(screen.getByRole('button', { name: restore })).toBeVisible()
  })
})
