export type MelofuseIsotypeCut = 'master' | 'small'

export const melofuseIsotypeCuts = {
  master: {
    width: 115,
    height: 100,
    path: 'M0 0 L50 50 L0 100 Z M50 50 L80 20 L80 50 L50 80 Z M85 0 L100 0 A15 15 0 0 1 115 15 L115 100 L85 100 Z',
  },
  small: {
    width: 117,
    height: 100,
    path: 'M0 0 L50 50 L0 100 Z M50 50 L78 22 L78 56 L50 84 Z M87 0 L102 0 A15 15 0 0 1 117 15 L117 100 L87 100 Z',
  },
} as const satisfies Record<MelofuseIsotypeCut, { width: number; height: number; path: string }>
