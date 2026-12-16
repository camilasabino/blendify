export const SEED_TINTS = {
  clay: '#d9795a',
  sand: '#e6d9bf',
  sage: '#8fbfa8',
} as const

const EDITORIAL_TINTS = {
  amber: 'var(--color-accent)',
  ivory: 'var(--color-ink)',
  mutedAmber: 'var(--color-amber-muted)',
} as const

type SeedTint = (typeof EDITORIAL_TINTS)[keyof typeof EDITORIAL_TINTS]

type EditorialSeed = Readonly<{ name: string; tint: SeedTint }>

type EditorialTrack = Readonly<{ title: string; seed: 0 | 1 | 2 }>

export const EDITORIAL_MIX: Readonly<{
  seeds: readonly [EditorialSeed, EditorialSeed, EditorialSeed]
  tracks: readonly EditorialTrack[]
}> = {
  seeds: [
    { name: 'Led Zeppelin', tint: EDITORIAL_TINTS.amber },
    { name: 'Muddy Waters', tint: EDITORIAL_TINTS.ivory },
    { name: 'Etta James', tint: EDITORIAL_TINTS.mutedAmber },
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
