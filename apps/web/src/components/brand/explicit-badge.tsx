import type { MouseEvent } from 'react'
import { useT } from '@/i18n/use-t'
import { cn, focusRing, toSpotifyUrl } from '@/lib/utils'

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
  href,
  linkLabel,
  className,
}: Readonly<{
  name: string
  explicit?: boolean
  href?: string | null
  linkLabel?: string
  className?: string
}>) {
  const url = toSpotifyUrl(href)
  return (
    <span className={cn('flex min-w-0 items-center gap-1.5', className)}>
      {url ? (
        <a
          href={url}
          target="_blank"
          rel="noopener noreferrer"
          aria-label={linkLabel}
          title={name}
          onClick={(event: MouseEvent) => event.stopPropagation()}
          className={cn(
            '-my-0.5 min-w-0 truncate rounded-sm py-0.5 underline-offset-4 hover:underline',
            focusRing,
          )}
        >
          {name}
        </a>
      ) : (
        <span className="truncate" title={name}>
          {name}
        </span>
      )}
      <ExplicitBadge explicit={explicit} />
    </span>
  )
}
