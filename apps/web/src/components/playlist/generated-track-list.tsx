import {
  useId,
  type KeyboardEvent,
  type MouseEvent,
  type ReactNode,
} from 'react'
import type { TrackDto } from '@blendify/contracts'
import { ExternalLink } from 'lucide-react'
import { TrackTitle } from '@/components/brand/explicit-badge'
import { TrackListToggle } from '@/components/playlist/track-list-disclosure'
import { useTrackListDisclosure } from '@/hooks/use-track-list-disclosure'
import { useT } from '@/i18n/use-t'
import { trackSpotifyUrl } from '@/lib/spotify-links'
import {
  cn,
  focusRing,
  formatCreditedArtists,
  formatDuration,
  toSpotifyUrl,
} from '@/lib/utils'

export function TrackSpotifyLink({ track }: Readonly<{ track: TrackDto }>) {
  const t = useT()
  const href = toSpotifyUrl(trackSpotifyUrl(track))
  if (!href) {
    return <span aria-hidden className="size-9 shrink-0" />
  }

  const accessibleName = t('guestResult.openTrackInSpotify', {
    track: track.name,
    artists: formatCreditedArtists(track),
  })

  return (
    <a
      href={href}
      target="_blank"
      rel="noopener noreferrer"
      aria-label={accessibleName}
      title={t('preview.openInSpotify')}
      onClick={(event: MouseEvent) => event.stopPropagation()}
      onMouseDown={(event: MouseEvent) => event.stopPropagation()}
      onKeyDown={(event: KeyboardEvent) => event.stopPropagation()}
      className={cn(
        'me-2 inline-flex size-9 shrink-0 items-center justify-center rounded-control text-ink-secondary transition-colors hover:bg-hover hover:text-ink',
        focusRing,
      )}
    >
      <ExternalLink aria-hidden className="size-3.5" />
      <span className="sr-only">{t('common.opensNewTab')}</span>
    </a>
  )
}

export function GeneratedTrackList({
  tracks,
  label,
  accessory,
}: Readonly<{
  tracks: TrackDto[]
  label?: string
  accessory?: (track: TrackDto, position: number) => ReactNode
}>) {
  const t = useT()
  const listId = useId()
  const disclosure = useTrackListDisclosure(tracks)

  if (tracks.length === 0) {
    return null
  }

  return (
    <div className="overflow-hidden rounded-card border border-divider bg-card">
      <ol id={listId} aria-label={label ?? t('guestResult.trackList')}>
        {disclosure.visible.map((track, trackIndex) => (
          <li
            key={`${track.id}-${trackIndex}`}
            className="flex min-h-15 items-center gap-3 border-b border-row-line px-3 py-2 transition-colors duration-150 last:border-b-0 hover:bg-hover sm:gap-3.5"
          >
            <span className="w-6 shrink-0 text-right text-sm tabular-nums text-ink-muted">
              {trackIndex + 1}
            </span>
            <div className="min-w-0 flex-1">
              <TrackTitle
                name={track.name}
                explicit={track.explicit}
                className="type-control font-semibold text-ink"
              />
              <p
                className="truncate text-sm text-ink-secondary"
                title={formatCreditedArtists(track)}
              >
                {formatCreditedArtists(track)}
                {track.albumName ? ` · ${track.albumName}` : ''}
              </p>
            </div>
            {accessory ? accessory(track, trackIndex + 1) : null}
            <span
              className={cn(
                'shrink-0 text-sm tabular-nums text-ink-secondary',
                accessory && 'max-sm:hidden',
              )}
            >
              {formatDuration(track.durationMs)}
            </span>
            <TrackSpotifyLink track={track} />
          </li>
        ))}
      </ol>
      {disclosure.collapsible ? (
        <TrackListToggle
          expanded={disclosure.expanded}
          total={tracks.length}
          controls={listId}
          onToggle={disclosure.toggle}
        />
      ) : null}
    </div>
  )
}
