import { act, fireEvent, screen, within } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { MixPlaylistForm } from '@/components/playlist/mix-playlist-form'
import { messages } from '@/i18n/messages'
import { useLocaleStore } from '@/i18n/use-locale'
import { renderPlaylistCoverBase64 } from '@/lib/playlist-cover'
import { usePlaylistRunStore } from '@/stores/playlist-run-store'
import {
  jsonResponse,
  ndjsonResponse,
  renderWithProviders,
  setAuthState,
  stubApi,
  testUser,
  type FetchCall,
} from '@/test/app-harness'
import {
  guestJazzPlaylist as guestPlaylist,
  jazzPreview,
  PREVIEW_ID,
  previewState,
  publishedDestination,
} from '@/test/playlist-fixtures'

vi.mock('@/lib/playlist-cover', () => ({
  renderPlaylistCoverBase64: vi.fn().mockResolvedValue('cover-data'),
}))

const progress = {
  type: 'progress',
  phase: 'matching_tracks',
  current: 1,
  total: 1,
  percent: 90,
}

function stubGeneration() {
  return stubApi({
    'GET /api/genres': () =>
      jsonResponse({ genres: [{ id: 'jazz', name: 'Jazz' }] }),
    'POST /api/generate/mix': () =>
      ndjsonResponse(progress, { type: 'result', playlist: guestPlaylist }),
    'POST /api/previews/mix': () =>
      ndjsonResponse(progress, { type: 'result', playlist: jazzPreview() }),
    [`POST /api/previews/${PREVIEW_ID}/save`]: () =>
      jsonResponse(previewState(publishedDestination)),
    'GET /api/player/devices': () => jsonResponse({ devices: [] }),
  })
}

async function generateJazzMix(submitLabel: string) {
  const user = userEvent.setup()
  await user.click(screen.getByRole('radio', { name: 'Genres' }))
  await user.click(await screen.findByRole('button', { name: /Jazz/ }))
  await user.click(screen.getByRole('button', { name: submitLabel }))
  return screen.findByRole('heading', { name: 'Melofuse · Mix · Jazz' })
}

function refineFields(): HTMLElement {
  const heading = screen.getByRole('heading', { name: 'Filters' })
  return heading.parentElement as HTMLElement
}

function generationCalls(calls: FetchCall[]) {
  return calls.filter((call) => call.method === 'POST')
}

afterEach(() => {
  vi.unstubAllGlobals()
})

describe('MixPlaylistForm genre region', () => {
  afterEach(() => {
    useLocaleStore.getState().setLocale('en')
  })

  it('shows localized genre labels and submits canonical genre and region values', async () => {
    const es = messages.es
    setAuthState(null)
    const { calls } = stubApi({
      'GET /api/genres': () =>
        jsonResponse({
          genres: [
            {
              id: 'korean ballad',
              name: 'Korean Ballad',
            },
          ],
        }),
      'POST /api/generate/mix': () =>
        ndjsonResponse(progress, { type: 'result', playlist: guestPlaylist }),
    })
    renderWithProviders(<MixPlaylistForm />)
    act(() => useLocaleStore.getState().setLocale('es'))
    const user = userEvent.setup()

    await user.click(
      screen.getByRole('radio', { name: es['create.modeGenres'] }),
    )
    expect(
      screen.getByRole('button', { name: es['create.advanced'] }),
    ).toHaveAccessibleDescription(
      `${es['create.noFilters']} · ${es['create.orderSummary'].replace('{order}', es['create.order.random'])}`,
    )
    await user.click(
      screen.getByRole('button', { name: es['create.advanced'] }),
    )
    const region = screen.getByRole('button', {
      name: new RegExp(es['create.region']),
    })
    expect(region).toHaveTextContent(es['create.regionAny'])
    await user.click(
      await screen.findByRole('button', { name: 'Balada coreana' }),
    )
    await user.click(region)
    await user.click(
      await screen.findByRole('option', { name: es['region.brazilian'] }),
    )
    await user.click(
      screen.getByRole('button', { name: es['create.generateGuest'] }),
    )
    await vi.waitFor(() => {
      expect(generationCalls(calls)).toHaveLength(1)
    })
    expect(generationCalls(calls)[0].body).toMatchObject({
      kind: 'genre_mix',
      name: 'Melofuse · Mezcla · Balada coreana · Brasil',
      genreIds: ['korean ballad'],
      filters: { region: 'brazilian' },
    })
  })

  it('keeps Advanced collapsed until it is opened', async () => {
    setAuthState(null)
    stubGeneration()
    renderWithProviders(<MixPlaylistForm />)
    const user = userEvent.setup()

    const toggle = screen.getByRole('button', { name: 'Advanced' })
    expect(toggle).toHaveAttribute('aria-expanded', 'false')
    expect(toggle).toHaveAccessibleDescription('No filters · Order: Random')
    expect(screen.queryByRole('button', { name: /Decade/ })).toBeNull()
    expect(
      screen.queryByRole('switch', { name: 'Exclude live versions' }),
    ).toBeNull()

    await user.click(toggle)
    expect(toggle).toHaveAttribute('aria-expanded', 'true')
    await user.click(
      screen.getByRole('switch', { name: 'Exclude live versions' }),
    )
    expect(toggle).toHaveAttribute('aria-expanded', 'true')

    await user.click(toggle)
    expect(toggle).toHaveAccessibleDescription(
      'No live versions · Order: Random',
    )
    await user.click(toggle)
    expect(
      screen.getByRole('switch', { name: 'Exclude live versions' }),
    ).toHaveAttribute('aria-checked', 'true')
  })

  it('shows only the decade and live controls for an artist mix', async () => {
    setAuthState(null)
    stubGeneration()
    renderWithProviders(<MixPlaylistForm />)
    const user = userEvent.setup()

    await user.click(screen.getByRole('button', { name: 'Advanced' }))
    const section = refineFields()
    expect(
      within(section).getByRole('button', { name: /Decade/ }),
    ).toHaveAttribute('aria-haspopup', 'listbox')
    expect(
      within(section).getByRole('switch', { name: 'Exclude live versions' }),
    ).toHaveAttribute('aria-checked', 'false')
    expect(
      within(section).queryByRole('button', { name: /Region/ }),
    ).not.toBeInTheDocument()
    expect(
      within(section).queryByRole('button', { name: /Vocals/ }),
    ).not.toBeInTheDocument()
    expect(within(section).queryByText(/female/i)).not.toBeInTheDocument()
  })

  it('shows every filter in order under Advanced for genre mixes', async () => {
    setAuthState(null)
    stubGeneration()
    renderWithProviders(<MixPlaylistForm />)
    const user = userEvent.setup()

    await user.click(screen.getByRole('radio', { name: 'Genres' }))
    await user.click(screen.getByRole('button', { name: 'Advanced' }))

    const section = refineFields()
    const controls = within(section)
      .getAllByRole('button')
      .map((control) =>
        control.getAttribute('aria-haspopup') === 'listbox'
          ? control.textContent
          : null,
      )
      .filter(Boolean)
    expect(controls).toEqual(['Any region', 'Any', 'Any'])
    expect(
      within(section).getByRole('button', { name: /Region/ }),
    ).toHaveAttribute('aria-haspopup', 'listbox')
    expect(
      within(section).getByRole('button', { name: /Vocals/ }),
    ).toBeVisible()
    expect(
      within(section).getByRole('button', { name: /Decade/ }),
    ).toBeVisible()
    expect(
      within(section).getByRole('switch', { name: 'Exclude live versions' }),
    ).toBeVisible()
  })

  it('sends every selected genre mix filter canonically', async () => {
    setAuthState(null)
    const { calls } = stubApi({
      'GET /api/genres': () =>
        jsonResponse({ genres: [{ id: 'rock', name: 'Rock' }] }),
      'POST /api/generate/mix': () =>
        ndjsonResponse(progress, { type: 'result', playlist: guestPlaylist }),
    })
    renderWithProviders(<MixPlaylistForm />)
    const user = userEvent.setup()

    await user.click(screen.getByRole('radio', { name: 'Genres' }))
    await user.click(await screen.findByRole('button', { name: 'Rock' }))
    await user.click(screen.getByRole('button', { name: 'Advanced' }))
    await user.click(screen.getByRole('button', { name: /Region/ }))
    await user.click(await screen.findByRole('option', { name: 'Argentina' }))
    await user.click(screen.getByRole('button', { name: /Vocals/ }))
    await user.click(
      await screen.findByRole('option', { name: 'Female vocals' }),
    )
    await user.click(screen.getByRole('button', { name: /Decade/ }))
    await user.click(await screen.findByRole('option', { name: '1990–1999' }))
    await user.click(
      screen.getByRole('switch', { name: 'Exclude live versions' }),
    )
    await user.click(screen.getByRole('button', { name: 'Create Fuselist' }))

    await vi.waitFor(() => {
      expect(generationCalls(calls)).toHaveLength(1)
    })
    const [request] = generationCalls(calls)
    expect(request.body).toMatchObject({
      kind: 'genre_mix',
      name: 'Melofuse · Mix · Rock · Argentina',
      filters: {
        region: 'argentina',
        femaleVocals: true,
        releaseRange: { fromYear: 1990, toYear: 1999 },
        excludeLive: true,
      },
    })
    expect(request.body).not.toHaveProperty('decade')
  })

  describe('current decade', () => {
    afterEach(() => {
      vi.useRealTimers()
    })

    it('submits the current decade ending at the current year', async () => {
      vi.useFakeTimers({
        toFake: ['Date'],
        now: new Date('2026-10-01T12:00:00Z'),
      })
      setAuthState(null)
      const { calls } = stubGeneration()
      renderWithProviders(<MixPlaylistForm />)
      const user = userEvent.setup()

      await user.click(screen.getByRole('radio', { name: 'Genres' }))
      await user.click(await screen.findByRole('button', { name: /Jazz/ }))
      await user.click(screen.getByRole('button', { name: 'Advanced' }))
      await user.click(screen.getByRole('button', { name: /Decade/ }))
      await user.click(await screen.findByRole('option', { name: '2020–2026' }))
      await user.click(
        screen.getByRole('button', { name: 'Create Fuselist' }),
      )

      await vi.waitFor(() => {
        expect(generationCalls(calls)).toHaveLength(1)
      })
      expect(generationCalls(calls)[0].body).toMatchObject({
        filters: { releaseRange: { fromYear: 2020, toYear: 2026 } },
      })
    })
  })

  it('reopens Advanced with active filters on adjust and collapses it on Create another', async () => {
    setAuthState(null)
    stubGeneration()
    renderWithProviders(<MixPlaylistForm />)
    const user = userEvent.setup()

    await user.click(screen.getByRole('radio', { name: 'Genres' }))
    await user.click(await screen.findByRole('button', { name: /Jazz/ }))
    await user.click(screen.getByRole('button', { name: 'Advanced' }))
    await user.click(
      screen.getByRole('switch', { name: 'Exclude live versions' }),
    )
    await user.click(screen.getByRole('button', { name: 'Advanced' }))
    await user.click(screen.getByRole('button', { name: 'Create Fuselist' }))
    await screen.findByRole('heading', { name: 'Melofuse · Mix · Jazz' })

    await user.click(
      screen.getByRole('button', { name: 'Try different settings' }),
    )
    const toggle = screen.getByRole('button', { name: 'Advanced' })
    expect(toggle).toHaveAttribute('aria-expanded', 'true')
    expect(
      screen.getByRole('switch', { name: 'Exclude live versions' }),
    ).toHaveAttribute('aria-checked', 'true')

    await user.click(screen.getByRole('button', { name: 'Create another' }))
    expect(toggle).toHaveAttribute('aria-expanded', 'false')
    expect(toggle).toHaveAccessibleDescription('No filters · Order: Random')
    await user.click(toggle)
    expect(
      screen.getByRole('switch', { name: 'Exclude live versions' }),
    ).toHaveAttribute('aria-checked', 'false')
  })

  it('never sends artist-level filters chosen for genres with an artist mix', async () => {
    setAuthState(null)
    const { calls } = stubApi({
      'GET /api/genres': () =>
        jsonResponse({ genres: [{ id: 'jazz', name: 'Jazz' }] }),
      'GET /api/artists/search': () =>
        jsonResponse({
          artists: [{ id: 'artist-1', name: 'Radiohead', imageUrl: null }],
        }),
      'POST /api/generate/mix': () =>
        ndjsonResponse(progress, { type: 'result', playlist: guestPlaylist }),
    })
    renderWithProviders(<MixPlaylistForm />)
    const user = userEvent.setup()

    await user.click(screen.getByRole('radio', { name: 'Genres' }))
    await user.click(screen.getByRole('button', { name: 'Advanced' }))
    await user.click(screen.getByRole('button', { name: /Region/ }))
    await user.click(await screen.findByRole('option', { name: 'Argentina' }))
    await user.click(screen.getByRole('button', { name: /Vocals/ }))
    await user.click(
      await screen.findByRole('option', { name: 'Female vocals' }),
    )
    await user.click(screen.getByRole('button', { name: /Decade/ }))
    await user.click(await screen.findByRole('option', { name: '1980–1989' }))
    await user.click(screen.getByRole('radio', { name: 'Artists' }))
    expect(screen.queryByRole('button', { name: /Region/ })).toBeNull()
    expect(screen.queryByRole('button', { name: /Vocals/ })).toBeNull()
    await user.type(screen.getByRole('combobox'), 'Radiohead')
    await user.click(
      await screen.findByRole(
        'option',
        { name: /Radiohead/ },
        { timeout: 3_000 },
      ),
    )
    await user.click(
      screen.getByRole('switch', { name: 'Exclude live versions' }),
    )
    await user.click(screen.getByRole('button', { name: 'Create Fuselist' }))

    await vi.waitFor(() => {
      expect(generationCalls(calls)).toHaveLength(1)
    })
    const [request] = generationCalls(calls)
    expect(request.body).toMatchObject({
      kind: 'artist_mix',
      filters: {
        region: null,
        femaleVocals: false,
        releaseRange: { fromYear: 1980, toYear: 1989 },
        excludeLive: true,
      },
    })
    expect(request.body).not.toHaveProperty('region')

    await user.click(
      screen.getByRole('radio', { name: 'Genres', hidden: true }),
    )
    expect(
      screen.getByRole('button', { name: /Region/, hidden: true }),
    ).toHaveTextContent('Argentina')
    expect(
      screen.getByRole('button', { name: /Vocals/, hidden: true }),
    ).toHaveTextContent('Female vocals')
  })
})

describe('MixPlaylistForm artist search', () => {
  it('does not start a generation when Enter is pressed in the artist search', async () => {
    setAuthState(null)
    const { calls } = stubApi({
      'GET /api/artists/search': () =>
        jsonResponse({
          artists: [
            { id: 'artist-1', name: 'Radiohead', imageUrl: null },
            { id: 'artist-2', name: 'Portishead', imageUrl: null },
          ],
        }),
      'POST /api/generate/mix': () =>
        ndjsonResponse(progress, { type: 'result', playlist: guestPlaylist }),
    })
    renderWithProviders(<MixPlaylistForm />)
    const user = userEvent.setup()

    const search = screen.getByRole('combobox', { name: 'Artists' })
    await user.type(search, 'Radiohead')
    await user.click(
      await screen.findByRole(
        'option',
        { name: /Radiohead/ },
        { timeout: 3_000 },
      ),
    )
    expect(
      screen.getByRole('button', { name: 'Create Fuselist' }),
    ).toBeEnabled()

    await user.type(search, 'Portishead{Enter}')
    await screen.findByRole(
      'option',
      { name: /Portishead/ },
      { timeout: 3_000 },
    )
    await user.keyboard('{Enter}')

    expect(generationCalls(calls)).toHaveLength(0)
    expect(search).toHaveValue('Portishead')
  })
})

describe('MixPlaylistForm validation errors', () => {
  it('announces a missing artist on the artist search until one is added', async () => {
    setAuthState(null)
    const { calls } = stubApi({
      'GET /api/artists/search': () =>
        jsonResponse({
          artists: [{ id: 'artist-1', name: 'Radiohead', imageUrl: null }],
        }),
    })
    renderWithProviders(<MixPlaylistForm />)
    const user = userEvent.setup()

    const submit = screen.getByRole('button', { name: 'Create Fuselist' })
    fireEvent.submit((submit as HTMLButtonElement).form!)

    const alert = await screen.findByRole('alert')
    expect(alert).toHaveTextContent('Add at least one artist.')
    const search = screen.getByRole('combobox', { name: 'Artists' })
    expect(search).toHaveAttribute('aria-invalid', 'true')
    expect(search).toHaveAccessibleDescription('Add at least one artist.')
    expect(generationCalls(calls)).toHaveLength(0)

    await user.type(search, 'Radiohead')
    await user.click(
      await screen.findByRole(
        'option',
        { name: /Radiohead/ },
        { timeout: 3_000 },
      ),
    )

    expect(screen.queryByRole('alert')).toBeNull()
    expect(search).not.toHaveAttribute('aria-invalid')
    expect(search).not.toHaveAttribute('aria-describedby')
  })

  it('announces a missing genre on the genre search', async () => {
    setAuthState(null)
    stubGeneration()
    renderWithProviders(<MixPlaylistForm />)
    const user = userEvent.setup()

    await user.click(screen.getByRole('radio', { name: 'Genres' }))
    const submit = screen.getByRole('button', { name: 'Create Fuselist' })
    fireEvent.submit((submit as HTMLButtonElement).form!)

    expect(await screen.findByRole('alert')).toHaveTextContent(
      'Add at least one genre.',
    )
    const search = screen.getByRole('textbox', { name: 'Search genres…' })
    expect(search).toHaveAttribute('aria-invalid', 'true')
    expect(search).toHaveAccessibleDescription('Add at least one genre.')
  })

  it('announces a pasted list error on the paste field', async () => {
    setAuthState(null)
    const { calls } = stubApi({})
    renderWithProviders(<MixPlaylistForm />)
    const user = userEvent.setup()

    await user.click(
      screen.getByRole('button', { name: 'Paste a list of artists' }),
    )
    const paste = screen.getByRole('textbox', {
      name: 'Paste a list of artists',
    })
    expect(paste).toHaveAccessibleDescription('One artist per line.')
    await user.click(paste)
    await user.paste(
      Array.from({ length: 13 }, (_, index) => `Artist ${index}`).join('\n'),
    )
    await user.click(screen.getByRole('button', { name: 'Add artists' }))

    expect(await screen.findByRole('alert')).toHaveTextContent(
      'You can select up to 12 artists.',
    )
    expect(paste).toHaveAttribute('aria-invalid', 'true')
    expect(paste).toHaveAccessibleDescription(
      'You can select up to 12 artists. One artist per line.',
    )
    expect(calls.filter((call) => call.method === 'POST')).toHaveLength(0)
  })
})

describe('MixPlaylistForm pasted artist list', () => {
  const sade = { id: 'sade', name: 'Sade', imageUrl: null }
  const prince = { id: 'prince', name: 'Prince', imageUrl: null }

  afterEach(() => {
    act(() => useLocaleStore.getState().setLocale('en'))
  })

  function renderWithResponses(
    ...responses: { artists: (typeof sade)[]; unresolved: string[] }[]
  ) {
    setAuthState(null)
    const api = stubApi({
      'GET /api/genres': () => jsonResponse({ genres: [] }),
      'GET /api/artists/similar': () =>
        jsonResponse({ artists: [], hasMore: false, source: 'lastfm' }),
      'POST /api/artists/resolve': () => jsonResponse(responses.shift()),
      'POST /api/generate/mix': () =>
        ndjsonResponse(progress, { type: 'result', playlist: guestPlaylist }),
    })
    renderWithProviders(<MixPlaylistForm />)
    return api
  }

  async function pasteAndResolve(text: string, locale: 'en' | 'es' | 'pt' = 'en') {
    const user = userEvent.setup()
    const copy = messages[locale]
    await user.click(screen.getByRole('button', { name: copy['create.paste'] }))
    const field = screen.getByRole('textbox', { name: copy['create.paste'] })
    await user.click(field)
    await user.paste(text)
    await user.click(screen.getByRole('button', { name: copy['create.resolve'] }))
    return { user, field }
  }

  it('adds the resolved artists and keeps only the unresolved names, named in the error', async () => {
    renderWithResponses({ artists: [sade], unresolved: ['Prnce', 'Кино'] })

    const { field } = await pasteAndResolve('Sade\nPrnce\nКино')

    expect(await screen.findByRole('alert')).toHaveTextContent(
      'We couldn’t find: Prnce, Кино. Check the names and try again.',
    )
    expect(field).toHaveValue('Prnce\nКино')
    expect(field).toBeVisible()
    expect(field).toHaveAttribute('aria-invalid', 'true')
    expect(
      screen.getByRole('link', { name: 'Open Sade in Spotify' }),
    ).toBeInTheDocument()
  })

  it('keeps every name when none resolves', async () => {
    renderWithResponses({ artists: [], unresolved: ['Sdae', 'Prnce'] })

    const { field } = await pasteAndResolve('Sdae\nPrnce')

    expect(await screen.findByRole('alert')).toHaveTextContent(
      'We couldn’t find: Sdae, Prnce. Check the names and try again.',
    )
    expect(field).toHaveValue('Sdae\nPrnce')
  })

  it('clears the list and closes it when every name resolves', async () => {
    renderWithResponses({ artists: [sade, prince], unresolved: [] })

    const { field } = await pasteAndResolve('Sade\nPrince')

    await vi.waitFor(() => expect(field).toHaveValue(''))
    expect(field).not.toBeVisible()
    expect(screen.queryByRole('alert', { hidden: true })).toBeNull()
  })

  it('retries with only the corrected names and clears the error', async () => {
    const { calls } = renderWithResponses(
      { artists: [sade], unresolved: ['Prnce'] },
      { artists: [prince], unresolved: [] },
    )

    const { user, field } = await pasteAndResolve('Sade\nPrnce')
    await vi.waitFor(() => expect(field).toHaveValue('Prnce'))
    await user.clear(field)
    await user.type(field, 'Prince')
    await user.click(screen.getByRole('button', { name: 'Add artists' }))

    await vi.waitFor(() => expect(field).toHaveValue(''))
    expect(
      calls
        .filter((call) => call.url.endsWith('/api/artists/resolve'))
        .map((call) => call.body),
    ).toEqual([{ names: ['Sade', 'Prnce'] }, { names: ['Prince'] }])
    expect(screen.queryByText(/couldn’t find/)).toBeNull()
  })

  it('does not block generating with the artists that did resolve', async () => {
    const { calls } = renderWithResponses({
      artists: [sade],
      unresolved: ['Prnce'],
    })

    const { user, field } = await pasteAndResolve('Sade\nPrnce')
    await vi.waitFor(() => expect(field).toHaveValue('Prnce'))
    await user.click(
      screen.getByRole('button', { name: messages.en['create.generateGuest'] }),
    )

    await vi.waitFor(() =>
      expect(
        calls.find((call) => call.url.endsWith('/api/generate/mix'))?.body,
      ).toMatchObject({ kind: 'artist_mix', artistIds: ['sade'] }),
    )
  })

  it.each([
    ['es', 'No encontramos: Prnce. Revisa los nombres y vuelve a intentarlo.'],
    ['pt', 'Não encontramos: Prnce. Confira os nomes e tente de novo.'],
  ] as const)('names the unresolved artists in %s', async (locale, message) => {
    renderWithResponses({ artists: [sade], unresolved: ['Prnce'] })
    act(() => useLocaleStore.getState().setLocale(locale))

    await pasteAndResolve('Sade\nPrnce', locale)

    expect(await screen.findByRole('alert')).toHaveTextContent(message)
  })
})

describe('MixPlaylistForm generation modes', () => {
  it('generates through the Guest endpoint without publication fields', async () => {
    setAuthState(null)
    const { calls } = stubGeneration()
    renderWithProviders(<MixPlaylistForm />)

    expect(screen.getByRole('heading', { name: 'Your recipe' })).toBeVisible()
    expect(screen.queryByText('Add a cover image')).not.toBeInTheDocument()
    await generateJazzMix('Create Fuselist')

    const [request] = generationCalls(calls)
    expect(request.url).toBe('/api/generate/mix')
    expect(request.body).not.toHaveProperty('persistToLibrary')
    expect(request.body).not.toHaveProperty('coverImageBase64')
    expect(request.body).toMatchObject({
      kind: 'genre_mix',
      genreIds: ['jazz'],
    })

    expect(screen.getByText('Your Fuselist is ready')).toBeVisible()
    expect(screen.queryByText('Fuselist · not saved yet')).toBeNull()
    expect(screen.getByRole('heading', { name: 'Your recipe' })).toBeVisible()
    const songs = screen.getByRole('list', { name: 'Songs in this Fuselist' })
    expect(within(songs).getByText('So What')).toBeVisible()
    expect(
      within(songs).getByText('Miles Davis, John Coltrane · Kind of Blue'),
    ).toBeVisible()
    expect(
      screen.getByText(
        'This Fuselist is temporary. It stays in this browser tab until you close the tab, create another one or connect Spotify.',
      ),
    ).toBeVisible()
    expect(screen.queryByRole('link', { name: 'Open in Spotify' })).toBeNull()
    expect(
      screen.queryByRole('region', { name: 'Transfer with Soundiiz' }),
    ).toBeNull()
  })

  it('generates a Spotify preview from the same form without saving anything', async () => {
    setAuthState(testUser)
    const { calls } = stubGeneration()
    renderWithProviders(<MixPlaylistForm />)

    expect(screen.getByRole('heading', { name: 'Your recipe' })).toBeVisible()
    expect(screen.queryByText('Add a cover image')).not.toBeInTheDocument()
    await generateJazzMix('Create Fuselist')

    const [request] = generationCalls(calls)
    expect(request.url).toBe('/api/previews/mix')
    expect(request.body).toMatchObject({
      kind: 'genre_mix',
      genreIds: ['jazz'],
    })
    expect(request.body).not.toHaveProperty('persistToLibrary')
    expect(request.body).not.toHaveProperty('coverImageBase64')
    expect(generationCalls(calls)).toHaveLength(1)
    expect(screen.getByText('Fuselist · not saved yet')).toBeVisible()
    expect(
      screen.getByText(/This Fuselist is temporary/),
    ).toBeVisible()
    expect(screen.getByText('Add a cover image')).toBeVisible()
    expect(
      screen.getByRole('button', { name: 'Save to Spotify' }),
    ).toBeEnabled()
    expect(screen.getByRole('heading', { name: 'Your recipe' })).toBeVisible()
    expect(screen.queryByRole('link', { name: 'Open in Spotify' })).toBeNull()
    expect(renderPlaylistCoverBase64).not.toHaveBeenCalled()
    expect(screen.getByRole('tab', { name: 'Listen here' })).toBeVisible()
    expect(screen.getByText('So What')).toBeVisible()
  })

  it('saves exactly once with the edited title, however many times Save is activated', async () => {
    setAuthState(testUser)
    const { calls } = stubGeneration()
    renderWithProviders(<MixPlaylistForm />)
    const user = userEvent.setup()
    await generateJazzMix('Create Fuselist')

    await user.click(screen.getByRole('button', { name: 'Edit title' }))
    const input = screen.getByRole('textbox', { name: 'Playlist title' })
    await user.clear(input)
    await user.type(input, 'Late night jazz')
    await user.click(screen.getByRole('button', { name: 'Done' }))

    const save = screen.getByRole('button', { name: 'Save to Spotify' })
    await user.dblClick(save)
    await user.keyboard('{Enter}')
    await screen.findByRole('heading', { name: 'Saved to Spotify' })

    const saves = calls.filter((call) => call.url.endsWith('/save'))
    expect(saves).toHaveLength(1)
    expect(saves[0].body).toEqual({
      name: 'Late night jazz',
      persistToLibrary: true,
      coverImageBase64: 'cover-data',
      trackSelection: [{ position: 1, trackId: 'track-1' }],
    })
    expect(renderPlaylistCoverBase64).toHaveBeenCalledWith({
      title: 'Late night jazz',
      kind: 'mix',
    })
    expect(
      screen.getByRole('link', { name: /Open in Spotify/ }),
    ).toHaveAttribute('href', publishedDestination.spotifyUrl)
    expect(screen.getByRole('button', { name: 'Copy link' })).toBeVisible()
    expect(screen.queryByRole('button', { name: 'Save to Spotify' })).toBeNull()
    expect(screen.queryByText(/This Fuselist is temporary/)).toBeNull()
  })

  it('disables Save with a reason while the title is empty', async () => {
    setAuthState(testUser)
    stubGeneration()
    renderWithProviders(<MixPlaylistForm />)
    const user = userEvent.setup()
    await generateJazzMix('Create Fuselist')

    await user.click(screen.getByRole('button', { name: 'Edit title' }))
    await user.clear(screen.getByRole('textbox', { name: 'Playlist title' }))

    expect(
      screen.getByRole('button', { name: 'Save to Spotify' }),
    ).toBeDisabled()
    expect(screen.getByText('Add a title to save this playlist.')).toBeVisible()
  })
})

describe('MixPlaylistForm after an interrupted Spotify generation', () => {
  beforeEach(() => {
    usePlaylistRunStore.getState().discard()
  })

  it.each([
    ['the stream ends without a result', () => ndjsonResponse(progress)],
    [
      'the connection drops',
      () => Promise.reject(new TypeError('network error')),
    ],
  ])(
    'offers a plain retry when %s because generation writes nothing',
    async (_label, firstReply) => {
      setAuthState(testUser)
      let attempts = 0
      const api = stubApi({
        'GET /api/genres': () =>
          jsonResponse({ genres: [{ id: 'jazz', name: 'Jazz' }] }),
        'POST /api/previews/mix': () => {
          attempts += 1
          return attempts === 1
            ? firstReply()
            : ndjsonResponse(progress, {
                type: 'result',
                playlist: jazzPreview(),
              })
        },
        'GET /api/player/devices': () => jsonResponse({ devices: [] }),
      })
      const user = userEvent.setup()
      renderWithProviders(<MixPlaylistForm />)
      await user.click(screen.getByRole('radio', { name: 'Genres' }))
      await user.click(await screen.findByRole('button', { name: /Jazz/ }))
      await user.click(screen.getByRole('button', { name: 'Create Fuselist' }))
      await screen.findByRole('heading', {
        name: 'We couldn’t create your Fuselist',
      })

      expect(
        screen.getByRole('button', { name: 'Create Fuselist' }),
      ).toBeEnabled()
      expect(
        screen.queryByRole('button', { name: 'Create a new playlist anyway' }),
      ).toBeNull()
      await user.click(screen.getByRole('button', { name: 'Try again' }))
      await screen.findByText('Fuselist · not saved yet')

      const creations = generationCalls(api.calls)
      expect(creations).toHaveLength(2)
      expect(creations[1].body).toEqual(creations[0].body)
      expect(api.calls.some((call) => call.url.endsWith('/save'))).toBe(false)
    },
  )
})

describe('MixPlaylistForm recipe and defaults', () => {
  function stubRadiohead() {
    return stubApi({
      'GET /api/genres': () =>
        jsonResponse({ genres: [{ id: 'jazz', name: 'Jazz' }] }),
      'GET /api/artists/search': () =>
        jsonResponse({
          artists: [{ id: 'artist-1', name: 'Radiohead', imageUrl: null }],
        }),
      'POST /api/generate/mix': () =>
        ndjsonResponse(progress, { type: 'result', playlist: guestPlaylist }),
    })
  }

  async function pickRadiohead(user: ReturnType<typeof userEvent.setup>) {
    await user.type(screen.getByRole('combobox'), 'Radiohead')
    await user.click(
      await screen.findByRole(
        'option',
        { name: /Radiohead/ },
        { timeout: 3_000 },
      ),
    )
  }

  function recipe() {
    return screen
      .getByRole('heading', { name: 'Your recipe' })
      .closest('section') as HTMLElement
  }

  it('sends the unchanged defaults for an artist mix', async () => {
    setAuthState(null)
    const { calls } = stubRadiohead()
    renderWithProviders(<MixPlaylistForm />)
    const user = userEvent.setup()

    await pickRadiohead(user)
    await user.click(screen.getByRole('button', { name: 'Create Fuselist' }))

    await vi.waitFor(() => {
      expect(generationCalls(calls)).toHaveLength(1)
    })
    expect(generationCalls(calls)[0].body).toMatchObject({
      kind: 'artist_mix',
      artistIds: ['artist-1'],
      tracksPerSeed: 10,
      popularity: 'balanced',
      orderMode: 'random',
      filters: {
        region: null,
        femaleVocals: false,
        releaseRange: null,
        excludeLive: false,
      },
    })
  })

  it('sends the unchanged defaults for a genre mix', async () => {
    setAuthState(null)
    const { calls } = stubRadiohead()
    renderWithProviders(<MixPlaylistForm />)
    const user = userEvent.setup()

    await user.click(screen.getByRole('radio', { name: 'Genres' }))
    await user.click(await screen.findByRole('button', { name: /Jazz/ }))
    await user.click(screen.getByRole('button', { name: 'Create Fuselist' }))

    await vi.waitFor(() => {
      expect(generationCalls(calls)).toHaveLength(1)
    })
    expect(generationCalls(calls)[0].body).toMatchObject({
      kind: 'genre_mix',
      genreIds: ['jazz'],
      tracksPerSeed: 25,
      popularity: 'balanced',
      orderMode: 'random',
    })
  })

  it('sends familiarity from the main controls and order from Advanced', async () => {
    setAuthState(null)
    const { calls } = stubRadiohead()
    renderWithProviders(<MixPlaylistForm />)
    const user = userEvent.setup()

    await pickRadiohead(user)
    expect(screen.queryByRole('radio', { name: 'Song title A–Z' })).toBeNull()
    await user.click(screen.getByRole('radio', { name: 'Deep cuts' }))
    await user.click(screen.getByRole('button', { name: 'Advanced' }))
    await user.click(screen.getByRole('radio', { name: 'Song title A–Z' }))
    await user.click(screen.getByRole('button', { name: 'Advanced' }))
    expect(
      screen.getByRole('button', { name: 'Advanced' }),
    ).toHaveAccessibleDescription('No filters · Order: Song title A–Z')
    expect(within(recipe()).getByText('Deep cuts')).toBeVisible()
    expect(within(recipe()).getByText('Song title A–Z')).toBeVisible()
    await user.click(screen.getByRole('button', { name: 'Create Fuselist' }))

    await vi.waitFor(() => {
      expect(generationCalls(calls)).toHaveLength(1)
    })
    expect(generationCalls(calls)[0].body).toMatchObject({
      popularity: 'rarities',
      orderMode: 'title',
    })
  })

  it('mirrors the selection, settings and song budget in the recipe', async () => {
    setAuthState(null)
    stubRadiohead()
    renderWithProviders(<MixPlaylistForm />)
    const user = userEvent.setup()

    expect(
      within(recipe()).getByText('Your artists will come together here.'),
    ).toBeVisible()
    expect(within(recipe()).getByText('≈ 0')).toBeVisible()
    expect(within(recipe()).getByText('of 50 songs')).toBeVisible()
    expect(within(recipe()).getByText('Balanced')).toBeVisible()
    expect(within(recipe()).getByText('Random')).toBeVisible()
    expect(within(recipe()).getByText('No filters')).toBeVisible()

    await pickRadiohead(user)
    expect(
      within(recipe()).getByRole('img', {
        name: 'Artists in this recipe: Radiohead',
      }),
    ).toBeVisible()
    expect(within(recipe()).getByText('≈ 10')).toBeVisible()
    expect(within(recipe()).getByText('10 songs per artist')).toBeVisible()

    await user.click(screen.getByRole('radio', { name: 'Genres' }))
    expect(
      within(recipe()).getByText('Your genres will come together here.'),
    ).toBeVisible()
  })

  it('keeps the primary action inside the recipe and bound to the form', async () => {
    setAuthState(null)
    stubRadiohead()
    renderWithProviders(<MixPlaylistForm />)

    const submit = screen.getByRole('button', { name: 'Create Fuselist' })
    expect(recipe()).toContainElement(submit)
    expect((submit as HTMLButtonElement).form).toBe(
      document.querySelector('form'),
    )
    expect(submit).toHaveAccessibleDescription(expect.stringContaining('≈ 0'))
  })
})

describe('MixPlaylistForm pasted artists', () => {
  it('keeps two artists that share a name but not an id', async () => {
    setAuthState(testUser)
    stubApi({
      'GET /api/genres': () => jsonResponse({ genres: [] }),
      'POST /api/artists/resolve': () =>
        jsonResponse({
          artists: [
            { id: 'nirvana-us', name: 'Nirvana', imageUrl: null },
            { id: 'nirvana-uk', name: 'Nirvana', imageUrl: null },
          ],
          unresolved: [],
        }),
    })
    const user = userEvent.setup()
    renderWithProviders(<MixPlaylistForm />)

    await user.click(screen.getByRole('button', { name: 'Paste a list of artists' }))
    await user.type(
      screen.getByRole('textbox', { name: 'Paste a list of artists' }),
      'Nirvana{enter}NIRVANA',
    )
    await user.click(screen.getByRole('button', { name: 'Add artists' }))

    expect(await screen.findByRole('button', { name: 'Remove Nirvana (1)' })).toBeVisible()
    expect(screen.getByRole('button', { name: 'Remove Nirvana (2)' })).toBeVisible()
  })
})
