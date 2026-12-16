import { useId } from 'react'
import { Clock, RotateCcw } from 'lucide-react'
import { PlaylistCoverFallback } from '@/components/playlist/playlist-cover-fallback'
import type {
  GeneratedPlaylistDto,
  GenerationProgress,
  PlaylistTransferDto,
} from '@melofuse/contracts'
import { ProviderCredits } from '@/components/brand/provider-credits'
import { SpotifyLimitExplanation } from '@/components/brand/spotify-limit-explanation'
import { SpotifyArtwork } from '@/components/brand/spotify-artwork'
import {
  CuratedTracks,
  type TrackEditing,
} from '@/components/playlist/curated-tracks'
import { GeneratedTrackList } from '@/components/playlist/generated-track-list'
import {
  UNCURATED,
  curatedTracks,
  curationKey,
  keptPositions,
  type TrackCuration,
} from '@/components/playlist/track-curation'
import { PreviewRecipe } from '@/components/playlist/preview-recipe'
import { PreviewStage } from '@/components/playlist/preview-stage'
import { StatusBadge } from '@/components/ui/feedback'
import {
  guestArtwork,
  phaseMessageKey,
  type GuestArtwork,
  type RunFailureRecovery,
  type RunFailureView,
} from '@/components/playlist/generation-result-helpers'
import {
  FillStatusMessages,
  ResultFlowActions,
} from '@/components/playlist/generation-result-parts'
import { resultMeta } from '@/components/playlist/generation-result-helpers'
import {
  SpotifyPreviewResult,
  type SpotifyPreviewResultProps,
} from '@/components/playlist/spotify-preview-result'
import { TransferAction } from '@/components/playlist/transfer-action'
import { Button } from '@/components/ui/button'
import { useConnectSpotify } from '@/hooks/use-connect-spotify'
import { useGenerationFill } from '@/hooks/use-generation-feedback'
import { useT } from '@/i18n/use-t'
import type { MessageKey } from '@/i18n/messages'
import type { AppMode } from '@/lib/capabilities'
import { LASTFM_URL } from '@/lib/lastfm'
import type { GenerationOutcome } from '@/lib/playlist-generation'
import { cn, focusRing } from '@/lib/utils'

function songProgressLabel(
  progress: GenerationProgress,
  t: ReturnType<typeof useT>,
): string | null {
  if (progress.phase !== 'matching_tracks') {
    return null
  }
  return t('create.progressCount', {
    current: progress.current,
    total: progress.total,
  })
}

function progressAnnouncement(
  progress: GenerationProgress | null,
  workingHintKey: MessageKey,
  t: ReturnType<typeof useT>,
): string {
  if (!progress) {
    return t(workingHintKey)
  }
  const label = t(phaseMessageKey(progress.phase))
  const count = songProgressLabel(progress, t)
  return count ? `${label}, ${count}` : label
}

export function GenerationProgressBar({
  progress,
  progressLabel,
}: Readonly<{
  progress: GenerationProgress | null
  progressLabel: string
}>) {
  const percent = progress?.percent ?? 0
  return (
    <progress
      className={cn(
        'generation-progress h-1.5 w-full overflow-hidden rounded-full',
        !progress && 'generation-progress--indeterminate',
      )}
      max={100}
      value={progress ? percent : undefined}
      aria-label={progressLabel}
    />
  )
}

function readyKey(mode: AppMode): MessageKey {
  return mode === 'guest' ? 'create.readyGuest' : 'create.ready'
}

function failedTitleKey(mode: AppMode): MessageKey {
  return mode === 'guest' ? 'create.failedTitleGuest' : 'create.failedTitle'
}

function leaveNoteKey(mode: AppMode): MessageKey {
  return mode === 'guest' ? 'create.leaveNoteGuest' : 'spotifyPreview.leaveNote'
}

function GeneratingState({
  mode,
  progress,
  workingHintKey,
  requestStarted,
}: Readonly<{
  mode: AppMode
  progress: GenerationProgress | null
  workingHintKey: MessageKey
  requestStarted: boolean
}>) {
  const t = useT()
  const percent = progress?.percent ?? 0
  const progressLabel = progress
    ? t(phaseMessageKey(progress.phase))
    : t(workingHintKey)
  const progressCount = progress ? songProgressLabel(progress, t) : null
  const metaLine = progressCount ?? ''

  return (
    <div className="space-y-3">
      <div className="flex items-baseline justify-between gap-4">
        <p className="text-sm font-medium text-ink">{progressLabel}</p>
        {progress ? (
          <span className="shrink-0 text-xs font-medium tabular-nums text-accent-fg">
            {percent}%
          </span>
        ) : null}
      </div>
      <GenerationProgressBar
        progress={progress}
        progressLabel={progressLabel}
      />
      {metaLine ? (
        <p className="type-caption text-ink-muted">{metaLine}</p>
      ) : null}
      {requestStarted ? (
        <p className="type-caption leading-relaxed text-ink-muted">
          {t(leaveNoteKey(mode))}
        </p>
      ) : null}
    </div>
  )
}

function ReconnectAction() {
  const t = useT()
  const connectSpotify = useConnectSpotify()
  return (
    <Button type="button" variant="secondary" onClick={connectSpotify}>
      {t('nav.connectSpotify')}
    </Button>
  )
}

function GenerationErrorActions({
  recovery,
  onRetry,
}: Readonly<{
  recovery: RunFailureRecovery
  onRetry: () => void
}>) {
  const t = useT()
  switch (recovery) {
    case 'retry':
      return (
        <Button type="button" variant="secondary" onClick={onRetry}>
          <RotateCcw aria-hidden className="size-4" />
          {t('common.retry')}
        </Button>
      )
    case 'reconnect':
      return <ReconnectAction />
    case 'none':
      return null
  }
}

function GenerationErrorState({
  failure,
  onRetry,
}: Readonly<{
  failure: RunFailureView
  onRetry: () => void
}>) {
  return (
    <div className="space-y-4">
      <p role="alert" className="text-sm leading-relaxed text-danger">
        {failure.message}
      </p>
      {failure.explainsSpotifyLimit ? <SpotifyLimitExplanation /> : null}
      <GenerationErrorActions recovery={failure.recovery} onRetry={onRetry} />
    </div>
  )
}

export function GuestCover({
  artwork,
  fallbackId,
}: Readonly<{ artwork: GuestArtwork | null; fallbackId: string }>) {
  const t = useT()
  if (artwork) {
    return (
      <a
        href={artwork.spotifyUrl}
        target="_blank"
        rel="noopener noreferrer"
        aria-label={t('guestResult.openArtworkInSpotify')}
        title={t('guestResult.openArtworkInSpotify')}
        className={cn('shrink-0 rounded-[4px] lg:rounded-[8px]', focusRing)}
      >
        <SpotifyArtwork src={artwork.imageUrl} className="size-20 sm:size-24" />
      </a>
    )
  }
  return (
    <PlaylistCoverFallback id={fallbackId} className="size-20 sm:size-24" />
  )
}

function GuestReadyResult({
  titleId,
  readyLabel,
  playlist,
  editing,
  requestedTrackCount,
  preparedTransfer,
  onTransferPrepared,
  onRegenerate,
  onAdjust,
  onCreateAnother,
}: Readonly<{
  titleId: string
  readyLabel: string
  playlist: GeneratedPlaylistDto
  editing: TrackEditing | null
  requestedTrackCount: number
  preparedTransfer: PlaylistTransferDto | null
  onTransferPrepared?: (transfer: PlaylistTransferDto, preparedFor: TrackCuration) => void
  onRegenerate: () => void
  onAdjust: () => void
  onCreateAnother: () => void
}>) {
  const t = useT()
  const trackCount = playlist.tracks.length
  const curation = editing?.curation ?? UNCURATED
  const keptTracks = curatedTracks(playlist.tracks, curation).map(({ track }) => track)
  const transferPositions = keptPositions(playlist.tracks, curation)
  const { isNearCompleteFill, isShortFill } = useGenerationFill(
    trackCount,
    requestedTrackCount,
  )
  const artwork = guestArtwork(playlist.coverArtwork)

  return (
    <PreviewStage
      identity={
        <div className="space-y-5">
          <div className="flex items-start gap-4">
            <GuestCover artwork={artwork} fallbackId={playlist.name} />
            <div className="min-w-0 space-y-2">
              <StatusBadge tone="neutral" icon={Clock}>
                {readyLabel}
              </StatusBadge>
              <h2 id={titleId} className="type-title break-words text-ink">
                {playlist.name}
              </h2>
              {playlist.description ? (
                <p className="break-words text-sm text-ink-secondary">
                  {playlist.description}
                </p>
              ) : null}
              <p className="text-sm text-ink-secondary">
                {resultMeta(keptTracks, t)}
              </p>
              <FillStatusMessages
                trackCount={trackCount}
                requestedTrackCount={requestedTrackCount}
                isNearCompleteFill={isNearCompleteFill}
                isShortFill={isShortFill}
              />
            </div>
          </div>
          <PreviewRecipe generation={playlist.generation} />
        </div>
      }
      actions={
        <>
          <p className="text-sm leading-relaxed text-ink-secondary">
            {t('guestResult.temporary')}
          </p>
          {playlist.transfer ? (
            <TransferAction
              key={`${playlist.transfer.token}:${curationKey(curation)}`}
              offer={playlist.transfer}
              trackPositions={
                curation.removed.length > 0 ? transferPositions : undefined
              }
              preparedTransfer={preparedTransfer}
              onPrepared={(transfer) => onTransferPrepared?.(transfer, curation)}
              onRegenerate={onRegenerate}
            />
          ) : null}
          <ResultFlowActions
            onCreateAnother={onCreateAnother}
            onAdjust={onAdjust}
          />
        </>
      }
      music={
        <>
          <CuratedTracks tracks={playlist.tracks} editing={editing}>
            {({ tracks, rowAction }) => (
              <GeneratedTrackList tracks={tracks} rowAction={rowAction} />
            )}
          </CuratedTracks>
          <ProviderCredits spotify lastFmHref={LASTFM_URL} />
        </>
      }
    />
  )
}

export type SpotifyPanelBinding = Readonly<
  Pick<SpotifyPreviewResultProps, 'session' | 'actions' | 'focusOnArrival'>
>

function guestAnnouncementMeta(
  playlist: GeneratedPlaylistDto,
  editing: TrackEditing | null,
  t: ReturnType<typeof useT>,
): string {
  const kept = curatedTracks(playlist.tracks, editing?.curation ?? UNCURATED)
  return resultMeta(
    kept.map(({ track }) => track),
    t,
  )
}

function GuestResultBody({
  titleId,
  readyLabel,
  outcome,
  editing,
  requestedTrackCount,
  preparedTransfer,
  onTransferPrepared,
  onRetry,
  onAdjust,
  onCreateAnother,
}: Readonly<{
  titleId: string
  readyLabel: string
  outcome: GenerationOutcome & { mode: 'guest' }
  editing: TrackEditing | null
  requestedTrackCount: number
  preparedTransfer: PlaylistTransferDto | null
  onTransferPrepared?: (transfer: PlaylistTransferDto, preparedFor: TrackCuration) => void
  onRetry: () => void
  onAdjust: () => void
  onCreateAnother: () => void
}>) {
  return (
    <GuestReadyResult
      titleId={titleId}
      readyLabel={readyLabel}
      playlist={outcome.playlist}
      editing={editing}
      requestedTrackCount={requestedTrackCount}
      preparedTransfer={preparedTransfer}
      onTransferPrepared={onTransferPrepared}
      onRegenerate={onRetry}
      onAdjust={onAdjust}
      onCreateAnother={onCreateAnother}
    />
  )
}

export function GenerationResultPanel({
  mode,
  isGenerating,
  result,
  progress,
  failure,
  requestedTrackCount,
  workingTitleKey,
  workingHintKey,
  requestStarted = false,
  preparedTransfer = null,
  onTransferPrepared,
  editing = null,
  spotify = null,
  copied,
  onCopy,
  onRetry,
  onAdjust,
  onCreateAnother,
}: Readonly<{
  mode: AppMode
  isGenerating: boolean
  result: GenerationOutcome | null
  progress: GenerationProgress | null
  failure: RunFailureView | null
  requestedTrackCount: number
  workingTitleKey: MessageKey
  workingHintKey: MessageKey
  requestStarted?: boolean
  preparedTransfer?: PlaylistTransferDto | null
  onTransferPrepared?: (transfer: PlaylistTransferDto, preparedFor: TrackCuration) => void
  editing?: TrackEditing | null
  spotify?: SpotifyPanelBinding | null
  copied: boolean
  onCopy: (url: string) => void
  onRetry: () => void
  onAdjust: () => void
  onCreateAnother: () => void
}>) {
  const t = useT()
  const titleId = useId()

  if (!isGenerating && !result && !failure) {
    return null
  }

  const showError = !isGenerating && failure != null
  const showResult = !isGenerating && !showError && result != null
  const spotifyResult =
    showResult && result.mode === 'spotify' && spotify !== null ? result : null
  const guestResult = showResult && result.mode === 'guest' ? result : null
  const readyLabel = t(readyKey(result?.mode ?? mode))
  let title = readyLabel
  if (guestResult) {
    title = guestResult.playlist.name
  }
  if (isGenerating) {
    title = t(workingTitleKey)
  } else if (showError) {
    title = t(failedTitleKey(mode))
  }

  let announcement = ''
  if (isGenerating) {
    announcement = progressAnnouncement(progress, workingHintKey, t)
  } else if (guestResult) {
    announcement = `${readyLabel}: ${guestResult.playlist.name}. ${guestAnnouncementMeta(guestResult.playlist, editing, t)}`
  }

  return (
    <section
      aria-labelledby={titleId}
      className={cn(
        'animate-fade-up',
        (isGenerating || showError) &&
          'space-y-4 rounded-panel border bg-panel p-5 shadow-panel sm:p-6',
        showError && 'border-danger-line',
        isGenerating && 'border-divider',
      )}
    >
      {spotifyResult && spotify ? (
        <SpotifyPreviewResult
          titleId={titleId}
          outcome={spotifyResult}
          session={spotify.session}
          actions={spotify.actions}
          editing={editing}
          requestedTrackCount={requestedTrackCount}
          focusOnArrival={spotify.focusOnArrival}
          copied={copied}
          onCopy={onCopy}
          onGenerateAgain={onRetry}
          onAdjust={onAdjust}
          onCreateAnother={onCreateAnother}
        />
      ) : guestResult ? (
        <output className="sr-only">{announcement}</output>
      ) : (
        <>
          <h2 id={titleId} className="type-heading text-ink">
            {title}
          </h2>
          <output className="sr-only">{announcement}</output>
        </>
      )}
      {isGenerating ? (
        <GeneratingState
          mode={mode}
          progress={progress}
          workingHintKey={workingHintKey}
          requestStarted={requestStarted}
        />
      ) : null}
      {showError ? (
        <GenerationErrorState failure={failure} onRetry={onRetry} />
      ) : null}
      {guestResult ? (
        <GuestResultBody
          titleId={titleId}
          readyLabel={readyLabel}
          outcome={guestResult}
          editing={editing}
          requestedTrackCount={requestedTrackCount}
          preparedTransfer={preparedTransfer}
          onTransferPrepared={onTransferPrepared}
          onRetry={onRetry}
          onAdjust={onAdjust}
          onCreateAnother={onCreateAnother}
        />
      ) : null}
    </section>
  )
}
