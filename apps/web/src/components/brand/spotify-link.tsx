import type { KeyboardEvent, MouseEvent } from 'react'
import { ExternalLink } from 'lucide-react'
import { useT } from '@/i18n/use-t'
import { cn, focusRing, toSpotifyUrl } from '@/lib/utils'

type SpotifyLinkProps = Readonly<{
  href: string | null | undefined
  label: string
  title?: string
  className?: string
}>

export function SpotifyLink({
  href,
  label,
  title = label,
  className,
}: SpotifyLinkProps) {
  const t = useT()
  const url = toSpotifyUrl(href)
  if (!url) {
    return null
  }

  return (
    <a
      href={url}
      target="_blank"
      rel="noopener noreferrer"
      aria-label={label}
      title={title}
      onClick={(event: MouseEvent) => event.stopPropagation()}
      onMouseDown={(event: MouseEvent) => event.stopPropagation()}
      onKeyDown={(event: KeyboardEvent) => event.stopPropagation()}
      className={cn(
        'inline-flex size-[43px] shrink-0 items-center justify-center rounded-control text-ink-secondary transition-colors hover:bg-hover hover:text-ink',
        focusRing,
        className,
      )}
    >
      <ExternalLink aria-hidden className="size-3.5" />
      <span className="sr-only">{t('common.opensNewTab')}</span>
    </a>
  )
}
