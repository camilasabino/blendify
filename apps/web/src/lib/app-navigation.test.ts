import {
  appSectionOf,
  isCreateHome,
  usesShellWidth,
  showsSectionLinks,
  visibleSections,
} from '@/lib/app-navigation'

describe('appSectionOf', () => {
  it.each([
    ['/app', 'create'],
    ['/app/mix', 'create'],
    ['/app/discover', 'create'],
    ['/app/ai', 'create'],
    ['/app/library', 'library'],
    ['/app/stats', 'library'],
    ['/app/stats/', 'library'],
  ])('places %s in the %s section', (pathname, section) => {
    expect(appSectionOf(pathname)).toBe(section)
  })

  it.each(['/', '/terms', '/privacy', '/spotify-access', '/app/unknown'])(
    'leaves %s outside any section',
    (pathname) => {
      expect(appSectionOf(pathname)).toBeNull()
    },
  )
})

describe('visibleSections', () => {
  const allowed = {
    isResolved: true,
    canGenerate: true,
    canUseLibrary: false,
    termsAccepted: true,
  }

  it('offers only Create to a Guest who may create playlists', () => {
    expect(visibleSections(allowed)).toEqual(['create'])
  })

  it('adds Library for a Spotify session', () => {
    expect(visibleSections({ ...allowed, canUseLibrary: true })).toEqual([
      'create',
      'library',
    ])
  })

  it.each([
    ['the session is unresolved', { isResolved: false }],
    ['creation is restricted', { canGenerate: false, canUseLibrary: true }],
    ['the Terms are pending', { termsAccepted: false, canUseLibrary: true }],
  ])('offers no destinations while %s', (_reason, override) => {
    expect(visibleSections({ ...allowed, ...override })).toEqual([])
  })
})

describe('showsSectionLinks', () => {
  it('skips the Create links on the Create home, which already lists them', () => {
    expect(isCreateHome('/app')).toBe(true)
    expect(showsSectionLinks('create', '/app', ['create'])).toBe(false)
    expect(showsSectionLinks('create', '/app/mix', ['create'])).toBe(true)
  })

  it('shows the Library links on both of its views', () => {
    expect(showsSectionLinks('library', '/app/library', ['create', 'library'])).toBe(true)
    expect(showsSectionLinks('library', '/app/stats', ['create', 'library'])).toBe(true)
  })

  it('hides links for a section the listener cannot reach', () => {
    expect(showsSectionLinks('library', '/app/stats', ['create'])).toBe(false)
    expect(showsSectionLinks(null, '/terms', ['create'])).toBe(false)
  })
})

describe('usesShellWidth', () => {
  it('gives the Create home, Mix, Discover, Create with AI, Library and Stats the full shell width', () => {
    expect(usesShellWidth('/app')).toBe(true)
    expect(usesShellWidth('/app/mix')).toBe(true)
    expect(usesShellWidth('/app/discover/')).toBe(true)
    expect(usesShellWidth('/app/ai')).toBe(true)
    expect(usesShellWidth('/app/library')).toBe(true)
    expect(usesShellWidth('/app/stats')).toBe(true)
    expect(usesShellWidth('/app/stats/')).toBe(true)
  })

  it('keeps reading pages on the reading width', () => {
    expect(usesShellWidth('/terms')).toBe(false)
    expect(usesShellWidth('/privacy')).toBe(false)
  })
})
