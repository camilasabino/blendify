import {
  clearAppReturnTarget,
  consumeAppReturnTarget,
  markAppReturnTarget,
} from './app-return-target'

const STORAGE_KEY = 'melofuse.appReturnTo'

beforeEach(() => {
  sessionStorage.clear()
})

afterEach(() => {
  vi.unstubAllEnvs()
  vi.unstubAllGlobals()
})

describe('app return target', () => {
  it.each(['/create/mix', '/create/discover', '/create/ai'])(
    'remembers %s and gives it back once',
    (path) => {
      markAppReturnTarget(path, 1_000)

      expect(consumeAppReturnTarget(2_000)).toBe(path)
      expect(consumeAppReturnTarget(2_000)).toBeNull()
      expect(sessionStorage.getItem(STORAGE_KEY)).toBeNull()
    },
  )

  it.each([
    'https://evil.example/create/mix',
    '//evil.example/create/mix',
    '/create/mix?next=/stats',
    '/create/mix#fragment',
    '/create/mixer',
    'app/mix',
    '/create',
    '/',
    '',
  ])('refuses %s as a return target', (path) => {
    markAppReturnTarget(path)

    expect(sessionStorage.getItem(STORAGE_KEY)).toBeNull()
    expect(consumeAppReturnTarget()).toBeNull()
  })

  it.each(['/library', '/stats'])(
    'refuses the Spotify-only route %s',
    (path) => {
      markAppReturnTarget(path)

      expect(consumeAppReturnTarget()).toBeNull()
    },
  )

  it('drops a pending target when an unsupported path starts a new login', () => {
    markAppReturnTarget('/create/discover', 1_000)

    markAppReturnTarget('/', 1_100)

    expect(consumeAppReturnTarget(1_200)).toBeNull()
  })

  it('forgets a target once it is too old', () => {
    markAppReturnTarget('/create/mix', 0)

    expect(consumeAppReturnTarget(15 * 60_000 + 1)).toBeNull()
  })

  it('refuses a target marked in the future', () => {
    markAppReturnTarget('/create/mix', 5_000)

    expect(consumeAppReturnTarget(4_000)).toBeNull()
  })

  it.each([
    'not json',
    '"/create/mix"',
    '{"target":"/create/mix"}',
    '{"target":"/library","markedAt":1000}',
    '{"target":"/create/mix","markedAt":"1000"}',
  ])('ignores the malformed stored value %s', (raw) => {
    sessionStorage.setItem(STORAGE_KEY, raw)

    expect(consumeAppReturnTarget(1_100)).toBeNull()
    expect(sessionStorage.getItem(STORAGE_KEY)).toBeNull()
  })

  it('refuses Create with AI while the feature is disabled', () => {
    vi.stubEnv('VITE_AI_CREATION_ENABLED', 'false')

    markAppReturnTarget('/create/ai', 1_000)
    expect(sessionStorage.getItem(STORAGE_KEY)).toBeNull()

    sessionStorage.setItem(
      STORAGE_KEY,
      JSON.stringify({ target: '/create/ai', markedAt: 1_000 }),
    )
    expect(consumeAppReturnTarget(1_100)).toBeNull()
  })

  it('can be cleared explicitly', () => {
    markAppReturnTarget('/create/ai', 1_000)

    clearAppReturnTarget()

    expect(consumeAppReturnTarget(1_100)).toBeNull()
  })

  it('tolerates unavailable storage', () => {
    const blocked = () => {
      throw new Error('blocked')
    }
    vi.stubGlobal('sessionStorage', {
      getItem: blocked,
      setItem: blocked,
      removeItem: blocked,
    })

    expect(() => markAppReturnTarget('/create/mix')).not.toThrow()
    expect(() => clearAppReturnTarget()).not.toThrow()
    expect(consumeAppReturnTarget()).toBeNull()
  })
})
