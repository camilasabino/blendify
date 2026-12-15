import { useId, type ReactNode, type RefObject } from 'react'
import { Clock } from 'lucide-react'
import type {
  AiIntentSummary,
  AiSessionDestinationDto,
  TrackDto,
} from '@blendify/contracts'
import { LastFmAttribution } from '@/components/brand/lastfm-attribution'
import { SpotifyAttribution } from '@/components/brand/spotify-attribution'
import { GeneratedTrackList } from '@/components/playlist/generated-track-list'
import { guestArtwork } from '@/components/playlist/generation-result-helpers'
import { GuestCover } from '@/components/playlist/generation-result-panel'
import { CreateAnotherButton } from '@/components/playlist/generation-result-parts'
import { PlaylistPreview } from '@/components/playlist/playlist-preview'
import { PreviewStage } from '@/components/playlist/preview-stage'
import { StatusBadge } from '@/components/ui/feedback'
import type { AiGeneratedExecution } from '@/hooks/use-ai-session'
import { useT } from '@/i18n/use-t'
import type { AppMode } from '@/lib/capabilities'
import { formatSongCount } from '@/lib/song-count'
import { formatListeningTime } from '@/lib/utils'
import { isSpotifyDestination } from './ai-destination-state'
import { PlaylistTitleField } from '@/components/spotify-destination/playlist-title-field'
import { AiUnmetConstraints } from './ai-unmet-constraints'

type AiGeneratedPlaylistProps = Readonly<{
  intent: AiIntentSummary
  result: AiGeneratedExecution
  title: string | null
  suggestedTitle: string
  onTitleChange: (title: string | null) => void
  isTitleLocked: boolean
  destination: AiSessionDestinationDto | null
  mode: AppMode
  headingRef: RefObject<HTMLHeadingElement | null>
  onStartOver: () => void
  showTracks?: boolean
  trackAccessory?: (track: TrackDto, position: number) => ReactNode
  interpretation?: ReactNode
  musicExtra?: ReactNode
  children: ReactNode
}>

export function AiGeneratedPlaylist({
  intent,
  result,
  title,
  suggestedTitle,
  onTitleChange,
  isTitleLocked,
  destination,
  mode,
  headingRef,
  onStartOver,
  showTracks = true,
  trackAccessory,
  interpretation,
  musicExtra,
  children,
}: AiGeneratedPlaylistProps) {
  const t = useT()
  const { playlist } = result
  const artwork = guestArtwork(playlist.coverArtwork)
  const titleId = useId()
  const meta = [
    formatSongCount(result.trackCount, t),
    result.durationMs > 0 ? formatListeningTime(result.durationMs) : null,
  ]
    .filter(Boolean)
    .join(' · ')
  const hasUnmetDuration = result.unmetConstraints.some(
    (constraint) => constraint.type === 'duration',
  )
  const requestedDuration =
    intent.targetDurationMinutes !== null && !hasUnmetDuration
      ? t('ai.result.durationRequested', {
          minutes: intent.targetDurationMinutes,
        })
      : null
  const published = destination?.status === 'published' ? destination : null
  const canPlayPreview = mode === 'spotify' && !trackAccessory

  let trackList: ReactNode = null
  if (showTracks) {
    if (canPlayPreview) {
      trackList = (
        <PlaylistPreview
          mode="full"
          tracks={playlist.tracks}
          spotifyId={published?.spotifyId}
          spotifyUrl={published?.spotifyUrl}
        />
      )
    } else {
      trackList = (
        <GeneratedTrackList
          tracks={playlist.tracks}
          accessory={trackAccessory}
        />
      )
    }
  }

  return (
    <section aria-labelledby={titleId} className="animate-fade-up">
      <PreviewStage
        identity={
          <div className="space-y-5">
            <div className="flex items-start gap-4">
              <GuestCover artwork={artwork} fallbackId={playlist.name} />
              <div className="min-w-0 flex-1 space-y-2">
                <StatusBadge tone="accent" icon={Clock}>
                  {t('ai.result.eyebrow')}
                </StatusBadge>
                <PlaylistTitleField
                  titleId={titleId}
                  title={title}
                  suggestedTitle={suggestedTitle}
                  onTitleChange={onTitleChange}
                  isLocked={isTitleLocked}
                  headingRef={headingRef}
                >
                  <p className="text-sm text-ink-secondary">
                    {meta}
                    {requestedDuration ? (
                      <span className="text-ink-muted">
                        {' '}
                        · {requestedDuration}
                      </span>
                    ) : null}
                  </p>
                </PlaylistTitleField>
              </div>
            </div>
            {interpretation}
            {showTracks ? (
              <AiUnmetConstraints constraints={result.unmetConstraints} />
            ) : null}
            <div className="space-y-2">
              {isSpotifyDestination(destination) ? null : (
                <p className="text-sm text-ink-secondary">
                  {t('ai.result.previewNote')}
                </p>
              )}
              <SpotifyAttribution
                label={
                  artwork
                    ? t('guestResult.attributionWithArtwork')
                    : t('guestResult.attribution')
                }
              />
            </div>
          </div>
        }
        actions={
          <>
            {children}
            <div className="space-y-3 border-t border-divider pt-4">
              <CreateAnotherButton onClick={onStartOver} />
            </div>
          </>
        }
        music={
          <>
            {musicExtra}
            {trackList}
            <LastFmAttribution />
          </>
        }
      />
    </section>
  )
}
