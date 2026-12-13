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
    { name: 'Soda Stereo', tint: SEED_TINTS.clay },
    { name: 'Tame Impala', tint: SEED_TINTS.sand },
    { name: 'Caetano Veloso', tint: SEED_TINTS.sage },
  ],
  tracks: [
    { title: 'De música ligera', seed: 0 },
    { title: 'The Less I Know the Better', seed: 1 },
    { title: 'Sampa', seed: 2 },
    { title: 'Persiana Americana', seed: 0 },
    { title: 'Let It Happen', seed: 1 },
    { title: 'Odara', seed: 2 },
  ],
}

export const EDITORIAL_DISCOVER: Readonly<{
  origin: string
  related: readonly EditorialSeed[]
}> = {
  origin: 'Tame Impala',
  related: [
    { name: 'Pond', tint: SEED_TINTS.clay },
    { name: 'Temples', tint: SEED_TINTS.sand },
    { name: 'Allah-Las', tint: SEED_TINTS.sage },
  ],
}
