import { melofuseIsotypeCuts } from '@/components/brand/melofuse-isotype'
import type { CreationMethodId } from '@/lib/creation-methods'

export type SymbolTone = 'amber' | 'ivory'

type SymbolModule = Readonly<{ path: string; tone: SymbolTone }>

type CreationSymbolGeometry = Readonly<{
  width: number
  modules: readonly SymbolModule[]
}>

export const SYMBOL_HEIGHT = 100

function isotypeModules(): readonly string[] {
  return melofuseIsotypeCuts.master.path.split(/(?<=Z)\s*/)
}

const [mLead, mDiagonal, mStem] = isotypeModules()

export const CREATION_SYMBOLS: Readonly<Record<CreationMethodId, CreationSymbolGeometry>> = {
  mix: {
    width: melofuseIsotypeCuts.master.width,
    modules: [
      { path: mLead, tone: 'amber' },
      { path: mDiagonal, tone: 'ivory' },
      { path: mStem, tone: 'amber' },
    ],
  },
  discover: {
    width: 115,
    modules: [
      { path: 'M0 0 L30 0 L30 100 L0 100 Z', tone: 'ivory' },
      { path: 'M35 0 L65 0 A50 50 0 0 1 65 100 L35 100 L85 50 Z', tone: 'amber' },
    ],
  },
  ai: {
    width: 105,
    modules: [
      {
        path: 'M0.06 47.5 A50 50 0 0 1 50 0 L90 0 A15 15 0 0 1 105 15 L105 30 L50 30 A20 20 0 0 0 30.16 47.5 Z',
        tone: 'amber',
      },
      {
        path: 'M0.06 52.5 A50 50 0 0 0 50 100 L90 100 A15 15 0 0 0 105 85 L105 70 L50 70 A20 20 0 0 1 30.16 52.5 Z',
        tone: 'ivory',
      },
    ],
  },
}
