import { ExternalLink } from 'lucide-react'
import { useT } from '@/i18n/use-t'
import { lastFmArtistPageUrl } from '@/lib/lastfm'
import { cn, focusRing } from '@/lib/utils'

type LastFmArtistLinkProps = Readonly<{
  name: string
  url?: string
}>

export function LastFmArtistLink({ name, url }: LastFmArtistLinkProps) {
  const t = useT()
  const label = t('artist.viewOnLastfm', { name })

  return (
    <a
      href={lastFmArtistPageUrl(name, url)}
      target="_blank"
      rel="noopener noreferrer"
      aria-label={`${label} ${t('common.opensNewTab')}`}
      title={label}
      className={cn(
        'inline-flex size-9 shrink-0 items-center justify-center rounded-full text-ink-muted transition-colors hover:bg-hover hover:text-ink',
        focusRing,
      )}
    >
      <ExternalLink aria-hidden className="size-3.5" />
    </a>
  )
}
