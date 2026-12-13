import { BlendifyMark } from '@/components/brand/blendify-mark'
import { cn } from '@/lib/utils'

const COVER_TREATMENTS = [
  { ground: 'from-amber-500 to-amber-700', mark: 'text-on-accent' },
  { ground: 'from-charcoal-600 to-charcoal-700', mark: 'text-amber-400' },
  { ground: 'from-cream-400 to-cream-500', mark: 'text-charcoal-900' },
  { ground: 'from-amber-700 to-charcoal-700', mark: 'text-cream-100' },
] as const

function treatmentFor(id: string) {
  let hash = 0
  for (const char of id) {
    hash = (hash * 31 + char.charCodeAt(0)) % COVER_TREATMENTS.length
  }
  return COVER_TREATMENTS[hash]
}

export function PlaylistCoverFallback({
  id,
  className,
}: Readonly<{ id: string; className?: string }>) {
  const { ground, mark } = treatmentFor(id)

  return (
    <span
      aria-hidden
      className={cn(
        'flex size-12 shrink-0 items-center justify-center rounded-art bg-linear-to-br',
        ground,
        className,
      )}
    >
      <BlendifyMark decorative className={cn('size-7', mark)} />
    </span>
  )
}
