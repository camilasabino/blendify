import {
  artistSpotifyUrl,
  canonicalSpotifyUrl,
  resolveSpotifyUrl,
  trackSpotifyUrl,
} from './spotify-links'

const TRACK_ID = '4uLU6hMCjMI75M1A2tKUQC'

describe('canonicalSpotifyUrl', () => {
  it.each(['artist', 'track', 'playlist'] as const)(
    'builds the canonical %s URL from a stable identifier',
    (entity) => {
      expect(canonicalSpotifyUrl(entity, TRACK_ID)).toBe(
        `https://open.spotify.com/${entity}/${TRACK_ID}`,
      )
    },
  )

  it.each([
    '',
    '  ',
    null,
    undefined,
    '../evil',
    'a/b',
    'id?x=1',
    'id#frag',
    'id with space',
    'spotify:track:abc',
    'a'.repeat(65),
  ])('refuses the unusable identifier %j', (id) => {
    expect(canonicalSpotifyUrl('track', id)).toBeNull()
  })
})

describe('resolveSpotifyUrl', () => {
  it('prefers a validated provider URL over the constructed one', () => {
    expect(
      resolveSpotifyUrl('track', 'https://open.spotify.com/track/provider', TRACK_ID),
    ).toBe('https://open.spotify.com/track/provider')
  })

  it.each([
    'javascript:alert(1)',
    'data:text/html,x',
    'http://open.spotify.com/track/x',
    'https://open.spotify.com.evil.example/track/x',
    'https://evil.example/track/x',
    'not a url',
  ])('falls back to the identifier when the provider URL is %s', (url) => {
    expect(resolveSpotifyUrl('track', url, TRACK_ID)).toBe(
      `https://open.spotify.com/track/${TRACK_ID}`,
    )
  })

  it('returns null when neither a safe URL nor an identifier exists', () => {
    expect(resolveSpotifyUrl('track', 'javascript:alert(1)', '')).toBeNull()
  })
})

describe('entity helpers', () => {
  it('resolves track and artist links without any request', () => {
    expect(trackSpotifyUrl({ id: TRACK_ID })).toBe(
      `https://open.spotify.com/track/${TRACK_ID}`,
    )
    expect(
      artistSpotifyUrl({ id: TRACK_ID, externalUrl: 'https://open.spotify.com/artist/x' }),
    ).toBe('https://open.spotify.com/artist/x')
  })
})
