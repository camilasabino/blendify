import { deriveCapabilities } from '@/lib/capabilities'

const user = {
  id: 'user-1',
  displayName: 'Camila',
  email: null,
  imageUrl: null,
}

describe('deriveCapabilities', () => {
  it('describes Guest Mode without a Spotify session', () => {
    expect(deriveCapabilities({ user: null, spotifyAccess: true, isInitialized: true })).toEqual({
      mode: 'guest',
      isResolved: true,
      canGenerate: true,
      canPublishToSpotify: false,
      canUseLibrary: false,
      canUseStats: false,
      canUsePlayback: false,
    })
  })

  it('describes Spotify Mode with a Spotify session', () => {
    expect(deriveCapabilities({ user, spotifyAccess: true, isInitialized: true })).toMatchObject({
      mode: 'spotify',
      canGenerate: true,
      canPublishToSpotify: true,
      canUseLibrary: true,
      canUseStats: true,
      canUsePlayback: true,
    })
  })

  it('reports an unresolved session while the auth probe runs', () => {
    expect(
      deriveCapabilities({ user: null, spotifyAccess: null, isInitialized: false })
        .isResolved,
    ).toBe(false)
  })

  it.each([null, user])(
    'turns generation off when access is restricted (%o)',
    (session) => {
      expect(
        deriveCapabilities({
          user: session,
          spotifyAccess: false,
          isInitialized: true,
        }).canGenerate,
      ).toBe(false)
    },
  )

  it('does not claim a restriction while access is unknown', () => {
    expect(
      deriveCapabilities({
        user: null,
        spotifyAccess: null,
        isInitialized: true,
      }).canGenerate,
    ).toBe(true)
  })
})
