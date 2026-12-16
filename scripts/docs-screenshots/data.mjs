import { artistImage, cover } from './isolation.mjs'

export const ARTISTS = [
  'The Lantern Cartel',
  'Mira Vale',
  'Northern Arcade',
  'Velvet Harbour',
  'Echo Meridian',
  'Saltwater Choir',
  'Paper Satellites',
  'Juniper Static',
].map((name, index) => ({
  id: `syn-artist-${index + 1}`,
  name,
  imageUrl: artistImage(index),
  externalUrl: `https://open.spotify.com/artist/syn-artist-${index + 1}`,
}))

export const GENRES = [
  { id: 'indie-rock', name: 'Indie Rock' },
  { id: 'jazz', name: 'Jazz' },
  { id: 'synthwave', name: 'Synthwave' },
  { id: 'folk', name: 'Folk' },
  { id: 'ambient', name: 'Ambient' },
  { id: 'soul', name: 'Soul' },
  { id: 'dream-pop', name: 'Dream Pop' },
  { id: 'post-rock', name: 'Post-Rock' },
]

const TITLES = [
  'Glass Harbour', 'Northbound Static', 'The Quiet Engine', 'Lanterns Over Tin',
  'Midnight Cartography', 'Signal and Salt', 'A Long Way to Blue', 'Copper Weather',
  'Hollow Parade', 'Neon Orchard', 'Slow Tide Radio', 'Paper Moons',
  'Velvet Static', 'Harbour Lights Out', 'Second Sunrise', 'Wire and Wonder',
  'Drift Protocol', 'Amber Hours', 'Tin Roof Lullaby', 'Afterglow Avenue',
  'Cartwheel Season', 'Low Orbit Love', 'Marble Rain', 'Parallel Summer',
  'Silver Telegraph', 'Quiet Riot Club', 'Satellite Garden', 'The Long Dimmer',
  'Echoes in Amber', 'Last Train to Nowhere',
]
const ALBUMS = ['Synthetic Sessions', 'Paper Weather', 'Low Orbit', 'Amber Hours', 'Signal and Salt']
const EXPLICIT_POSITIONS = new Set([2, 5, 9, 14, 21, 27])

export function track(index, seedArtists = ARTISTS.slice(0, 5)) {
  const artist = seedArtists[index % seedArtists.length]
  const guest = index % 6 === 4 ? seedArtists[(index + 1) % seedArtists.length] : null
  return {
    id: `syn-track-${index}`,
    name: TITLES[index % TITLES.length],
    artistId: artist.id,
    artistName: artist.name,
    artists: [
      { id: artist.id, name: artist.name },
      ...(guest ? [{ id: guest.id, name: guest.name }] : []),
    ],
    albumName: ALBUMS[index % ALBUMS.length],
    albumImageUrl: cover(index % 8),
    durationMs: 168_000 + ((index * 23_000) % 90_000),
    popularity: 40 + (index % 5) * 9,
    uri: `spotify:track:syn-track-${index}`,
    externalUrl: `https://open.spotify.com/track/syn-track-${index}`,
    explicit: EXPLICIT_POSITIONS.has(index),
  }
}

export const tracks = (count, seedArtists) =>
  Array.from({ length: count }, (_, index) => track(index, seedArtists))

export const PREVIEW_ID = 'AAAAAAAAAAAAAAAAAAAAAA'
const PREVIEW_LIFETIME_MS = 30 * 60 * 1000
export const previewExpiresAt = () => new Date(Date.now() + PREVIEW_LIFETIME_MS).toISOString()
export const PROGRESS = {
  type: 'progress',
  phase: 'matching_tracks',
  current: 3,
  total: 3,
  percent: 90,
}

export const ndjson = (events) => `${events.map((event) => JSON.stringify(event)).join('\n')}\n`

const DAY_MS = 86_400_000
const LIBRARY_ROWS = [
  ['Melofuse · Mix · The Lantern Cartel + Mira Vale', 'artist_mix', 30, 5, [0, 1]],
  ['Melofuse · Discover · Echo Meridian', 'discover_artist', 25, 3, [4]],
  ['Late night synthwave', 'genre_mix', 20, 6, []],
  ['Melofuse · Mix · Northern Arcade + Velvet Harbour', 'artist_mix', 24, 9, [2, 3]],
  ['Melofuse · Discover · Glass Harbour', 'discover_track', 18, 12, [0]],
  ['Melofuse · Mix · Folk + Ambient', 'genre_mix', 16, 15, []],
]

export function libraryPlaylists(now) {
  return LIBRARY_ROWS.map(([name, kind, trackCount, daysAgo, seedIndexes], index) => {
    const at = new Date(now - daysAgo * DAY_MS).toISOString()
    return {
      id: `syn-playlist-${index}`,
      name,
      kind,
      seedCount: Math.max(1, seedIndexes.length || (kind.includes('genre') ? 1 : 0)),
      trackCount,
      totalDurationMs: trackCount * 204_000,
      hasCover: index % 2 === 0,
      createdAt: at,
      publication: {
        state: index % 3 === 0 ? 'available' : index % 3 === 1 ? 'absent' : 'unknown',
        spotifyUrl:
          index % 3 === 1
            ? null
            : `https://open.spotify.com/playlist/syn-playlist-${index}`,
        checkedAt: index % 3 === 2 ? null : at,
      },
    }
  })
}
