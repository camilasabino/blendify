import { usePlaylistRunStore, type PlaylistRunSpec } from '@/stores/playlist-run-store'
import { reloadPage } from './reload-page'
import { registerUnsavedWork } from './unsaved-work'
import {
  reloadForNewVersion,
  VERSION_RELOAD_COOLDOWN_MS,
} from './version-reload'

vi.mock('./reload-page', () => ({ reloadPage: vi.fn() }))

const spec: PlaylistRunSpec = {
  feature: 'mix',
  mode: 'guest',
  request: {
    kind: 'genre_mix',
    name: 'Jazz',
    description: '',
    genreIds: ['jazz'],
    popularity: 'balanced',
    tracksPerSeed: 1,
    orderMode: 'random',
  },
}

function setOnline(online: boolean) {
  vi.spyOn(navigator, 'onLine', 'get').mockReturnValue(online)
}

afterEach(() => {
  vi.useRealTimers()
  vi.restoreAllMocks()
  vi.mocked(reloadPage).mockClear()
})

describe('reloadForNewVersion', () => {
  it('reloads once when the page is idle and online', () => {
    expect(reloadForNewVersion()).toBe(true)
    expect(reloadPage).toHaveBeenCalledTimes(1)
  })

  it('does not reload again within the cooldown, so a persistent failure cannot loop', () => {
    vi.useFakeTimers()
    expect(reloadForNewVersion()).toBe(true)

    vi.advanceTimersByTime(VERSION_RELOAD_COOLDOWN_MS - 1)
    expect(reloadForNewVersion()).toBe(false)
    expect(reloadPage).toHaveBeenCalledTimes(1)

    vi.advanceTimersByTime(1)
    expect(reloadForNewVersion()).toBe(true)
    expect(reloadPage).toHaveBeenCalledTimes(2)
  })

  it('does not reload while offline', () => {
    setOnline(false)

    expect(reloadForNewVersion()).toBe(false)
    expect(reloadPage).not.toHaveBeenCalled()
  })

  it('does not reload while a generation is running', () => {
    usePlaylistRunStore.getState().begin(spec)

    expect(reloadForNewVersion()).toBe(false)
    expect(reloadPage).not.toHaveBeenCalled()
  })

  it('never reloads when the loop guard cannot be stored', () => {
    vi.spyOn(Storage.prototype, 'getItem').mockImplementation(() => {
      throw new DOMException('denied', 'SecurityError')
    })

    expect(reloadForNewVersion()).toBe(false)
    expect(reloadPage).not.toHaveBeenCalled()
  })

  it('does not reload when the guard cannot be written', () => {
    vi.spyOn(Storage.prototype, 'setItem').mockImplementation(() => {
      throw new DOMException('full', 'QuotaExceededError')
    })

    expect(reloadForNewVersion()).toBe(false)
    expect(reloadPage).not.toHaveBeenCalled()
  })

  it('does not reload while there is unsaved work, and reloads once it is gone', () => {
    const release = registerUnsavedWork()

    expect(reloadForNewVersion()).toBe(false)
    expect(reloadPage).not.toHaveBeenCalled()

    release()
    expect(reloadForNewVersion()).toBe(true)
  })

  it('keeps the loop guard across a real page reload', async () => {
    expect(reloadForNewVersion()).toBe(true)

    vi.resetModules()
    const reloaded = await import('./version-reload')

    expect(reloaded.reloadForNewVersion()).toBe(false)
    expect(reloadPage).toHaveBeenCalledTimes(1)
  })

  it('does not stay locked out by a timestamp from the future', () => {
    sessionStorage.setItem('melofuse.versionReloadAt', String(Date.now() + 3_600_000))

    expect(reloadForNewVersion()).toBe(true)
  })
})
