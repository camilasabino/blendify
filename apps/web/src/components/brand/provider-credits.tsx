import type { ReactNode } from 'react'
import { SpotifyLogo } from '@/components/brand/spotify-mark'
import { useT } from '@/i18n/use-t'
import { LASTFM_API_TERMS_URL } from '@/lib/lastfm'
import { cn, focusRing } from '@/lib/utils'

type ProviderCreditsProps = Readonly<{
  spotify?: boolean
  lastFmHref?: string
  className?: string
}>

export function ProviderCredits({
  spotify = false,
  lastFmHref,
  className,
}: ProviderCreditsProps) {
  const t = useT()

  return (
    <div
      className={cn(
        'flex flex-wrap items-center justify-between gap-x-6 gap-y-3',
        className,
      )}
    >
      {spotify ? <SpotifyLogo alt={t('attribution.spotify')} /> : null}
      {lastFmHref ? (
        <span className="flex flex-wrap items-center gap-x-4 gap-y-1">
          <LastFmCreditLink href={lastFmHref}>
            {t('attribution.lastfm')}
          </LastFmCreditLink>
          <LastFmCreditLink href={LASTFM_API_TERMS_URL}>
            {t('attribution.lastfmTerms')}
          </LastFmCreditLink>
        </span>
      ) : null}
    </div>
  )
}

function LastFmCreditLink({
  href,
  children,
}: Readonly<{ href: string; children: ReactNode }>) {
  const t = useT()

  return (
    <a
      href={href}
      target="_blank"
      rel="noopener noreferrer"
      className={cn(
        'inline-flex min-h-6 items-center rounded-control text-xs text-ink-muted underline-offset-4 transition-colors hover:text-accent-fg hover:underline',
        focusRing,
      )}
    >
      {children} <span className="sr-only">{t('common.opensNewTab')}</span>
    </a>
  )
}
