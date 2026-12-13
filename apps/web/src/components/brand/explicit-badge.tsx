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
      className="inline-flex size-[17px] shrink-0 items-center justify-center rounded-[3px] bg-explicit text-[10.5px] font-extrabold leading-none text-explicit-ink"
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
