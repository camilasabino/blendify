export const SEED_TINTS = {
  clay: '#d9795a',
  sand: '#e6d9bf',
  sage: '#8fbfa8',
} as const

type SeedTint = (typeof SEED_TINTS)[keyof typeof SEED_TINTS]

type EditorialSeed = Readonly<{ name: string; tint: SeedTint }>

type EditorialTrack = Readonly<{ title: string; seed: 0 | 1 | 2 }>

export const EDITORIAL_MIX: Readonly<{
  seeds: readonly [EditorialSeed, EditorialSeed, EditorialSeed]
  tracks: readonly EditorialTrack[]
}> = {
  seeds: [
    { name: 'Led Zeppelin', tint: SEED_TINTS.clay },
    { name: 'Muddy Waters', tint: SEED_TINTS.sand },
    { name: 'Etta James', tint: SEED_TINTS.sage },
  ],
  tracks: [
    { title: 'Stairway to Heaven', seed: 0 },
    { title: 'Mannish Boy', seed: 1 },
    { title: 'At Last', seed: 2 },
    { title: 'Whole Lotta Love', seed: 0 },
    { title: 'Got My Mojo Working', seed: 1 },
    { title: 'I’d Rather Go Blind', seed: 2 },
  ],
}
