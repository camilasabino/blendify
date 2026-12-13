import { RecordDisc } from '@/components/brand/record-disc'
import { SEED_TINTS } from '@/components/brand/editorial-music'
import { cn } from '@/lib/utils'

const SLEEVE_TINTS = [SEED_TINTS.clay, SEED_TINTS.sand, SEED_TINTS.sage] as const

function tintFor(id: string): string {
  let hash = 0
  for (const char of id) {
    hash = (hash * 31 + char.charCodeAt(0)) % SLEEVE_TINTS.length
  }
  return SLEEVE_TINTS[hash]
}

export function PlaylistCoverFallback({
  id,
  className,
}: Readonly<{ id: string; className?: string }>) {
  const tint = tintFor(id)

  return (
    <span
      aria-hidden
      className={cn('relative size-14 shrink-0 overflow-hidden rounded-art', className)}
      style={{
        backgroundColor: `color-mix(in oklab, ${tint} 22%, var(--color-charcoal-800))`,
      }}
    >
      <span
        className="absolute left-[14%] top-[22%] h-[56%] w-0.75 rounded-full"
        style={{ backgroundColor: tint }}
      />
      <RecordDisc
        bands={[tint, tint]}
        ringStep={9}
        ringWidth={2.4}
        showMark={false}
        className="absolute left-[34%] top-1/2 size-[78%] -translate-y-1/2"
      />
    </span>
  )
}
