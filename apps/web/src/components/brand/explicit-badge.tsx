import { useT } from '@/i18n/use-t'
import { cn } from '@/lib/utils'

export function ExplicitBadge({ explicit }: Readonly<{ explicit?: boolean }>) {
  const t = useT()
  if (explicit !== true) {
    return null
  }
  const label = t('track.explicit')
  return (
    <span
      role="img"
      aria-label={label}
      title={label}
      className="inline-flex size-4 shrink-0 items-center justify-center rounded-[2px] bg-cream-300 text-[10px] font-bold leading-none text-charcoal-900"
    >
      E
    </span>
  )
}

export function TrackTitle({
  name,
  explicit,
  className,
}: Readonly<{
  name: string
  explicit?: boolean
  className?: string
}>) {
  return (
    <span className={cn('flex min-w-0 items-center gap-1.5', className)}>
      <span className="truncate" title={name}>
        {name}
      </span>
      <ExplicitBadge explicit={explicit} />
    </span>
  )
}
