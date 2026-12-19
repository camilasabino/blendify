import { screen, within } from '@testing-library/react'
import userEvent, { type UserEvent } from '@testing-library/user-event'
import { MixPlaylistForm } from '@/components/playlist/mix-playlist-form'
import {
  jsonResponse,
  ndjsonResponse,
  renderWithProviders,
  setAuthState,
  stubApi,
} from '@/test/app-harness'
import { guestJazzPlaylist } from '@/test/playlist-fixtures'

vi.mock('@/lib/playlist-cover', () => ({
  renderPlaylistCoverBase64: vi.fn().mockResolvedValue('cover-data'),
}))

function nirvana(id: string) {
  return {
    id,
    name: 'Nirvana',
    imageUrl: null,
    externalUrl: `https://open.spotify.com/artist/${id}`,
  }
}

const first = nirvana('nirvanaUs')
const second = nirvana('nirvanaUk')

function setup() {
  setAuthState(null)
  const api = stubApi({
    'GET /api/genres': () => jsonResponse({ genres: [] }),
    'GET /api/artists/search': () => jsonResponse({ artists: [first, second] }),
    'GET /api/artists/similar': () =>
      jsonResponse({ artists: [], hasMore: false, source: 'lastfm' }),
    'POST /api/generate/mix': () =>
      ndjsonResponse({ type: 'result', playlist: guestJazzPlaylist }),
  })
  renderWithProviders(<MixPlaylistForm />)
  return { ...api, user: userEvent.setup() }
}

async function searchOptions(user: UserEvent) {
  const search = screen.getByRole('combobox')
  await user.clear(search)
  await user.type(search, 'nirvana')
  const results = await screen.findByRole(
    'listbox',
    { name: 'Artist results' },
    { timeout: 2000 },
  )
  return within(results).getAllByRole('option')
}

async function selectBoth(user: UserEvent) {
  await user.click((await searchOptions(user))[0])
  await user.click((await searchOptions(user))[1])
}

async function generatedArtistIds(
  user: UserEvent,
  calls: ReturnType<typeof stubApi>['calls'],
) {
  await user.click(screen.getByRole('button', { name: 'Create Fuselist' }))
  const request = await vi.waitFor(() => {
    const call = calls.find((item) => item.url === '/api/generate/mix')
    expect(call).toBeDefined()
    return call!
  })
  return (request.body as { artistIds: string[] }).artistIds
}

afterEach(() => {
  vi.unstubAllGlobals()
})

describe('MixPlaylistForm homonymous artists', () => {
  it('keeps two same-name ids apart and sends both unchanged', async () => {
    const { user, calls } = setup()

    await selectBoth(user)

    expect(
      screen.getByRole('button', { name: 'Remove Nirvana (1)' }),
    ).toBeInTheDocument()
    expect(
      screen.getByRole('button', { name: 'Remove Nirvana (2)' }),
    ).toBeInTheDocument()
    expect(await generatedArtistIds(user, calls)).toEqual([first.id, second.id])
  })

  it('gives same-name results without artwork distinct accessible names', async () => {
    const { user } = setup()

    const options = await searchOptions(user)

    for (const [index, artist] of [first, second].entries()) {
      const position = `result ${index + 1} of 2 with this name`
      expect(options[index]).toHaveAccessibleName(`Nirvana, ${position}`)
      expect(
        screen.getByRole('link', {
          name: `Open Nirvana, ${position} in Spotify`,
        }),
      ).toHaveAttribute('href', expect.stringContaining(artist.id))
    }
  })

  it('does not add an already selected id again', async () => {
    const { user, calls } = setup()
    await user.click((await searchOptions(user))[0])

    const [selected, homonym] = await searchOptions(user)
    expect(selected).toHaveAttribute('aria-disabled', 'true')
    expect(homonym).not.toHaveAttribute('aria-disabled')
    await user.click(selected)

    expect(await generatedArtistIds(user, calls)).toEqual([first.id])
  })

  it.each([
    [1, second.id],
    [2, first.id],
  ])('removing homonym %i keeps the other one', async (position, remaining) => {
    const { user, calls } = setup()
    await selectBoth(user)

    await user.click(
      screen.getByRole('button', { name: `Remove Nirvana (${position})` }),
    )

    expect(
      screen.getByRole('button', { name: 'Remove Nirvana' }),
    ).toBeInTheDocument()
    expect(await generatedArtistIds(user, calls)).toEqual([remaining])
  })
})
