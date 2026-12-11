import { Unplug } from 'lucide-react'
import { ConnectSpotifyButton } from '@/components/layout/connect-spotify-button'
import { useT } from '@/i18n/use-t'

export function ReconnectNotice() {
  const t = useT()

  return (
    <div
      role="alert"
      className="mb-6 flex max-w-3xl flex-wrap items-center gap-3 rounded-card border border-divider bg-card px-4 py-3"
    >
      <Unplug aria-hidden className="size-4 shrink-0 text-accent-fg" />
      <p className="min-w-0 flex-1 text-sm text-cream-200">{t('reconnect.expired')}</p>
      <ConnectSpotifyButton variant="secondary" />
    </div>
  )
}
