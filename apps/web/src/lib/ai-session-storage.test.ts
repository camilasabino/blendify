import {
  clearStoredAiSession,
  readStoredAiSession,
  writeStoredAiSession,
} from './ai-session-storage'

afterEach(() => {
  vi.unstubAllGlobals()
  sessionStorage.clear()
})

describe('ai session storage', () => {
  it('round-trips the stored session', () => {
    writeStoredAiSession({
      sessionId: 'session-id',
      accessKey: 'access-key',
      prompt: 'Music like Björk',
      playlistTitle: 'Run',
      removedPositions: [],
      curatedResult: null,
    })

    expect(readStoredAiSession()).toEqual({
      sessionId: 'session-id',
      accessKey: 'access-key',
      prompt: 'Music like Björk',
      playlistTitle: 'Run',
      removedPositions: [],
      curatedResult: null,
    })
    expect(sessionStorage.getItem('melofuse.aiSession')).not.toBeNull()

    clearStoredAiSession()
    expect(readStoredAiSession()).toBeNull()
  })

  it('reads a session stored before songs could be removed', () => {
    sessionStorage.setItem(
      'melofuse.aiSession',
      JSON.stringify({ sessionId: 'a', accessKey: 'k', prompt: 'b', playlistTitle: null }),
    )

    expect(readStoredAiSession()).toEqual({
      sessionId: 'a',
      accessKey: 'k',
      prompt: 'b',
      playlistTitle: null,
      removedPositions: [],
      curatedResult: null,
    })
  })

  it('ignores malformed stored values', () => {
    sessionStorage.setItem('melofuse.aiSession', '{"sessionId":42}')
    expect(readStoredAiSession()).toBeNull()

    sessionStorage.setItem('melofuse.aiSession', 'not json')
    expect(readStoredAiSession()).toBeNull()
  })

  it('tolerates unavailable storage', () => {
    const blocked = () => {
      throw new Error('blocked')
    }
    vi.stubGlobal('sessionStorage', { getItem: blocked, setItem: blocked, removeItem: blocked })

    expect(() => writeStoredAiSession({ sessionId: 'a', accessKey: 'k', prompt: 'b', playlistTitle: null, removedPositions: [], curatedResult: null })).not.toThrow()
    expect(readStoredAiSession()).toBeNull()
    expect(() => clearStoredAiSession()).not.toThrow()
  })

})
