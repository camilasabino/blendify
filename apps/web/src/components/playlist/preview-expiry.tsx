import { Timer } from 'lucide-react'
import { useMinutesUntil } from '@/hooks/use-minutes-until'
import { useT } from '@/i18n/use-t'
import { cn } from '@/lib/utils'

const EXPIRING_SOON_MINUTES = 5

function expiryMessage(minutes: number, t: ReturnType<typeof useT>): string {
  if (minutes === 0) {
    return t('previewExpiry.expired')
  }
  if (minutes === 1) {
    return t('previewExpiry.underOneMinute')
  }
  return t('previewExpiry.minutes', { minutes })
}

export function PreviewExpiry({
  expiresAt,
  id,
  expiredHint,
}: Readonly<{ expiresAt: string; id?: string; expiredHint?: string }>) {
  const t = useT()
  const minutes = useMinutesUntil(expiresAt)
  if (minutes === null) {
    return null
  }
  const message = expiryMessage(minutes, t)
  const isExpiringSoon = minutes <= EXPIRING_SOON_MINUTES
  const hint = minutes === 0 ? expiredHint : undefined

  return (
    <div>
      {hint ? (
        <div
          id={id}
          className="space-y-1 rounded-card border border-divider bg-card p-4 text-sm leading-relaxed"
        >
          <p className="flex items-start gap-1.5 font-semibold text-warning">
            <Timer aria-hidden className="mt-[0.2em] size-4 shrink-0" />
            {message}
          </p>
          <p className="text-ink-secondary">{hint}</p>
        </div>
      ) : (
        <p
          data-expiring-soon={isExpiringSoon || undefined}
          className={cn(
            'type-caption flex items-center gap-1.5 tabular-nums',
            isExpiringSoon ? 'font-semibold text-warning' : 'text-ink-muted',
          )}
        >
          <Timer aria-hidden className="size-3.5 shrink-0" />
          {message}
        </p>
      )}
      <output className="sr-only">
        {minutes === 0 ? [message, hint].filter(Boolean).join(' ') : ''}
      </output>
    </div>
  )
}
