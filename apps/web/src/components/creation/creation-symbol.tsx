import {
  CREATION_SYMBOLS,
  SYMBOL_HEIGHT,
  type SymbolTone,
} from '@/components/creation/creation-symbol-geometry'
import type { CreationMethodId } from '@/lib/creation-methods'
import { cn } from '@/lib/utils'

const TONE_CLASS: Readonly<Record<SymbolTone, string>> = {
  amber: 'stroke-accent',
  ivory: 'stroke-ink',
}

const LAYERS = [
  {
    id: 'echo-far',
    tone: 'ivory',
    className:
      'translate-x-[28px] -translate-y-[14px] [stroke-opacity:0.28] motion-safe:group-hover:translate-x-[35px] motion-safe:group-hover:-translate-y-[17.5px] group-hover:[stroke-opacity:0.38]',
  },
  {
    id: 'echo-near',
    tone: 'amber',
    className:
      'translate-x-[14px] -translate-y-[7px] [stroke-opacity:0.5] motion-safe:group-hover:translate-x-[17.5px] motion-safe:group-hover:-translate-y-[8.75px] group-hover:[stroke-opacity:0.64]',
  },
  {
    id: 'front',
    tone: null,
    className:
      'motion-safe:group-hover:-translate-x-[3px] motion-safe:group-hover:translate-y-[1.5px]',
  },
] as const

type CreationSymbolProps = Readonly<{
  id: CreationMethodId
  className?: string
}>

export function CreationSymbol({ id, className }: CreationSymbolProps) {
  const { width, modules } = CREATION_SYMBOLS[id]

  return (
    <svg
      viewBox={`0 0 ${width} ${SYMBOL_HEIGHT}`}
      aria-hidden
      focusable="false"
      style={{ aspectRatio: `${width} / ${SYMBOL_HEIGHT}` }}
      className={cn('block w-auto overflow-visible', className)}
    >
      {LAYERS.map((layer) => (
        <g
          key={layer.id}
          data-layer={layer.id}
          className={cn(
            'transition-[translate,stroke-opacity] duration-(--duration-slow) ease-standard',
            layer.className,
          )}
        >
          {modules.map((module) => (
            <path
              key={module.path}
              d={module.path}
              className={cn(
                'line-art fill-tile transition-[fill] duration-(--duration-slow) ease-standard group-hover:fill-tile-hover',
                TONE_CLASS[layer.tone ?? module.tone],
              )}
            />
          ))}
        </g>
      ))}
    </svg>
  )
}
