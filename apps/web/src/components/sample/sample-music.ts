import type { TrackDto } from '@blendify/contracts'
import type { StackSeed } from '@/components/playlist/seed-stack'

type Cover = Readonly<{ ground: string; shapes: string }>

function svgDataUrl(svg: string): string {
  return `data:image/svg+xml,${encodeURIComponent(svg)}`
}

function coverArt({ ground, shapes }: Cover): string {
  return svgDataUrl(
    `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 96 96"><rect width="96" height="96" fill="${ground}"/>${shapes}</svg>`,
  )
}

const COVERS = {
  harbour: {
    ground: '#1f3550',
    shapes:
      '<circle cx="58" cy="34" r="17" fill="#d9703d"/><path d="M0 70c14-12 30-14 48-8s34 4 48-6v40H0z" fill="#8a5a46"/><path d="M0 82c16-8 32-8 48-3s32 3 48-4v25H0z" fill="#14110e" fill-opacity=".45"/>',
  },
  static: {
    ground: '#e9d8b4',
    shapes:
      '<g fill="#2b3a4a"><rect x="12" y="14" width="10" height="68"/><rect x="30" y="26" width="10" height="56"/><rect x="48" y="8" width="10" height="74"/><rect x="66" y="34" width="10" height="48"/></g><circle cx="80" cy="18" r="7" fill="#c8553d"/>',
  },
  engine: {
    ground: '#2b5a58',
    shapes:
      '<g fill="none" stroke="#e6cf80" stroke-width="5"><circle cx="48" cy="48" r="12"/><circle cx="48" cy="48" r="26" stroke-opacity=".7"/><circle cx="48" cy="48" r="40" stroke-opacity=".4"/></g>',
  },
  tin: {
    ground: '#6b3a34',
    shapes:
      '<path d="M0 96V58l32-24 32 24 32-24v62z" fill="#e8b4a8"/><path d="M0 96V76l32-18 32 18 32-18v38z" fill="#14110e" fill-opacity=".35"/><circle cx="72" cy="20" r="8" fill="#f3eadb"/>',
  },
  cartography: {
    ground: '#4a3a63',
    shapes:
      '<g fill="none" stroke="#c9b6e6" stroke-width="2.5"><path d="M-4 30c20-14 36 14 56 0s30-10 48-2"/><path d="M-4 52c20-14 36 14 56 0s30-10 48-2"/><path d="M-4 74c20-14 36 14 56 0s30-10 48-2"/></g><circle cx="30" cy="22" r="6" fill="#efbb66"/>',
  },
} as const satisfies Record<string, Cover>

export const SAMPLE_COVER_ART = {
  harbour: coverArt(COVERS.harbour),
  static: coverArt(COVERS.static),
  engine: coverArt(COVERS.engine),
  tin: coverArt(COVERS.tin),
  cartography: coverArt(COVERS.cartography),
} as const

export const SAMPLE_ARTISTS = {
  lantern: { id: 'sample-lantern', name: 'The Lantern Cartel', imageUrl: SAMPLE_COVER_ART.tin },
  mira: { id: 'sample-mira', name: 'Mira Vale', imageUrl: SAMPLE_COVER_ART.harbour },
  arcade: { id: 'sample-arcade', name: 'Northern Arcade', imageUrl: SAMPLE_COVER_ART.static },
  echo: { id: 'sample-echo', name: 'Echo Meridian', imageUrl: SAMPLE_COVER_ART.engine },
  paper: { id: 'sample-paper', name: 'Paper Satellites', imageUrl: SAMPLE_COVER_ART.cartography },
} as const satisfies Record<string, StackSeed>

export const SAMPLE_MIX_SEEDS: readonly StackSeed[] = [
  SAMPLE_ARTISTS.lantern,
  SAMPLE_ARTISTS.mira,
  SAMPLE_ARTISTS.arcade,
]

export const SAMPLE_DISCOVER_ORIGIN: StackSeed = SAMPLE_ARTISTS.echo

export const SAMPLE_DISCOVER_RELATED: readonly StackSeed[] = [
  SAMPLE_ARTISTS.paper,
  SAMPLE_ARTISTS.mira,
]

export const SAMPLE_PLAYLIST_SONG_COUNT = 30
export const SAMPLE_PLAYLIST_DURATION_MS = 6_720_000

function sampleTrack(
  index: number,
  name: string,
  durationMs: number,
  artists: readonly StackSeed[],
): TrackDto {
  const credited = artists.map((artist) => ({ id: artist.id, name: artist.name }))
  return {
    id: `sample-track-${index}`,
    name,
    artistId: artists[0].id,
    artistName: artists[0].name,
    artists: credited,
    durationMs,
    popularity: null,
    uri: `sample:track:${index}`,
  }
}

export const SAMPLE_TRACKS: TrackDto[] = [
  sampleTrack(1, 'Glass Harbour', 168_000, [SAMPLE_ARTISTS.lantern]),
  sampleTrack(2, 'Northbound Static', 191_000, [SAMPLE_ARTISTS.mira]),
  sampleTrack(3, 'The Quiet Engine', 214_000, [SAMPLE_ARTISTS.arcade]),
  sampleTrack(4, 'Lanterns Over Tin', 237_000, [SAMPLE_ARTISTS.lantern]),
  sampleTrack(5, 'Midnight Cartography', 168_000, [
    SAMPLE_ARTISTS.mira,
    SAMPLE_ARTISTS.arcade,
  ]),
]

export const SAMPLE_COVER_URL = SAMPLE_COVER_ART.harbour
export const SAMPLE_PLAYLIST_NAME = 'Night drive'
