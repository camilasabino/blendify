import { useId, type ReactNode } from 'react'
import type { TrackDto } from '@melofuse/contracts'
import { TrackTitle } from '@/components/brand/explicit-badge'
import { SpotifyLink } from '@/components/brand/spotify-link'
import type { TrackRowAction } from '@/components/playlist/curated-tracks'
import { TrackListToggle } from '@/components/playlist/track-list-disclosure'
import { occurrenceKeys } from '@/components/playlist/track-curation'
import { useTrackListDisclosure } from '@/hooks/use-track-list-disclosure'
import { useT } from '@/i18n/use-t'
import { trackSpotifyUrl } from '@/lib/spotify-links'
import {
  cn,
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

  return (
    <SpotifyLink
      href={href}
      label={t('guestResult.openTrackInSpotify', {
        track: track.name,
        artists: formatCreditedArtists(track),
      })}
      title={t('preview.openInSpotify')}
      className="me-2 size-9"
    />
  )
}

export function GeneratedTrackList({
  tracks,
  label,
  accessory,
  rowAction,
}: Readonly<{
  tracks: TrackDto[]
  label?: string
  accessory?: (track: TrackDto, position: number) => ReactNode
  rowAction?: TrackRowAction
}>) {
  const t = useT()
  const listId = useId()
  const disclosure = useTrackListDisclosure(tracks)
  const keys = occurrenceKeys(tracks)

  if (tracks.length === 0) {
    return null
  }

  return (
    <div className="overflow-hidden rounded-card border border-divider bg-card">
      <ol id={listId} aria-label={label ?? t('guestResult.trackList')}>
        {disclosure.visible.map((track, trackIndex) => (
          <li
            key={keys[trackIndex]}
            className="flex min-h-15 items-center gap-3 border-b border-row-line px-3 py-2 transition-colors duration-150 last:border-b-0 hover:bg-hover sm:gap-3.5"
          >
            <span className="w-6 shrink-0 text-right text-sm tabular-nums text-ink-muted">
              {trackIndex + 1}
            </span>
            <div className="min-w-0 flex-1">
              <TrackTitle
                name={track.name}
                explicit={track.explicit}
                href={trackSpotifyUrl(track)}
                linkLabel={t('guestResult.openTrackInSpotify', {
                  track: track.name,
                  artists: formatCreditedArtists(track),
                })}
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
                (accessory || rowAction) && 'max-sm:hidden',
              )}
            >
              {formatDuration(track.durationMs)}
            </span>
            {rowAction?.(track)}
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
