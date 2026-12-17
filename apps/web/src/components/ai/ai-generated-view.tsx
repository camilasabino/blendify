import {
  useEffect,
  useId,
  useRef,
  useState,
  type ReactNode,
  type RefObject,
} from 'react'
import { CircleCheck, Pin, SlidersHorizontal } from 'lucide-react'
import type {
  CreateAiRefinementRequest,
  PlaylistTransferDto,
  PublishAiPlaylistRequest,
  TrackDto,
} from '@melofuse/contracts'
import { PreviewExpiry } from '@/components/playlist/preview-expiry'
import {
  keptPositions,
  type TrackCuration,
} from '@/components/playlist/track-curation'
import { Checkbox } from '@/components/ui/checkbox'
import { Button } from '@/components/ui/button'
import { useAiRateLimitWait } from '@/hooks/use-ai-rate-limit-wait'
import { useAiRefinementDraft } from '@/hooks/use-ai-refinement-draft'
import { useMinutesUntil } from '@/hooks/use-minutes-until'
import { useUnsavedWork } from '@/hooks/use-unsaved-work'
import type {
  AiFlowState,
  AiRefinementActivity,
  AiRefinementSettlement,
} from '@/hooks/use-ai-session'
import { useT } from '@/i18n/use-t'
import { AiPublishOutcomeUnknownError } from '@/lib/ai-publish'
import type { AppMode } from '@/lib/capabilities'
import { AiGeneratedPlaylist } from './ai-generated-playlist'
import { isAiRateLimited } from './ai-copy'
import { AiPlaylistDestination } from './ai-playlist-destination'
import { AiRefinementBadge } from './ai-refinement-badge'
import { AiRefinementComposer } from './ai-refinement-composer'
import { refinementErrorMessage } from './ai-refinement-copy'
import { AiRefinementReview } from './ai-refinement-review'
import { useAiSuggestedTitle } from './ai-suggested-title'

type AiGeneratedFlow = Extract<AiFlowState, { phase: 'generated' }>

type AiGeneratedViewProps = Readonly<{
  flow: AiGeneratedFlow
  mode: AppMode
  playlistTitle: string | null
  onTitleChange: (title: string | null) => void
  curation: TrackCuration
  savedWithAnotherSelection: boolean
  onCurationChange: (curation: TrackCuration) => void
  headingRef: RefObject<HTMLHeadingElement | null>
  onStartOver: () => void
  onPublish: (input: PublishAiPlaylistRequest) => void
  onPrepareTransfer: (name: string) => Promise<PlaylistTransferDto>
  onRefine: (input: CreateAiRefinementRequest) => void
  onApply: () => void
  onDismiss: () => void
  settlement: AiRefinementSettlement | null
  onClearRefinementError: () => void
  interpretation?: ReactNode
}>

function expiredHintKey(mode: AppMode, transferAvailable: boolean) {
  if (mode === 'spotify') {
    return 'previewExpiry.aiSpotifyHint'
  }
  return transferAvailable
    ? 'previewExpiry.aiGuestHint'
    : 'previewExpiry.aiGuestNoTransferHint'
}

function statusMessageKey(
  activity: AiRefinementActivity | null,
  settlement: AiRefinementSettlement | null,
) {
  switch (activity) {
    case 'refining':
      return 'ai.refine.refining'
    case 'applying':
      return 'ai.refine.review.applying'
    case 'dismissing':
      return 'ai.refine.review.dismissing'
    case null:
      break
  }
  if (settlement === 'applied') {
    return 'ai.refine.applied'
  }
  return settlement === 'dismissed' ? 'ai.refine.dismissed' : null
}

export function AiGeneratedView({
  flow,
  mode,
  playlistTitle,
  onTitleChange,
  curation,
  savedWithAnotherSelection,
  onCurationChange,
  headingRef,
  onStartOver,
  onPublish,
  onPrepareTransfer,
  onRefine,
  onApply,
  onDismiss,
  settlement,
  onClearRefinementError,
  interpretation,
}: AiGeneratedViewProps) {
  const t = useT()
  const expiryId = useId()
  const minutesLeft = useMinutesUntil(flow.expiresAt)
  const showsExpiry = flow.destination === null && !flow.isPublishing
  const isExpired = showsExpiry && minutesLeft === 0
  const blockedBy = isExpired ? expiryId : null
  const suggestedTitle = useAiSuggestedTitle(flow.intent, flow.result.playlist)
  const draft = useAiRefinementDraft(flow.preservation)
  useUnsavedWork(draft.text.trim() !== '')
  const textareaRef = useRef<HTMLTextAreaElement>(null)
  const refineButtonRef = useRef<HTMLButtonElement>(null)
  const reviewHeadingRef = useRef<HTMLHeadingElement>(null)
  const reopenAfterDismiss = useRef(false)
  const pendingId = flow.refinement?.id ?? null
  const previousPendingId = useRef(pendingId)
  const previousSettlement = useRef(settlement)
  const isRefining = flow.refinementActivity === 'refining'
  const canRefine =
    flow.destination === null && !flow.isPublishing && flow.refinement === null
  const isComposing = draft.isOpen && canRefine
  const blocksDestination = flow.refinement !== null || isRefining
  const showsPendingNotice = blocksDestination && flow.destination === null
  const showsDestination =
    flow.destination !== null || (!blocksDestination && !isComposing)
  const statusKey = statusMessageKey(flow.refinementActivity, settlement)
  const refinementError = flow.refinementError
  const showsDetachedError =
    Boolean(refinementError) && !canRefine && flow.refinement === null
  const rateLimitError =
    isComposing && isAiRateLimited(refinementError) ? refinementError : null
  const rateLimitWaitSeconds = useAiRateLimitWait(rateLimitError)
  const hasRefinementSurface = isComposing || pendingId !== null
  const hadRefinementSurface = useRef(hasRefinementSurface)
  const { close: closeDraft, open: openDraft, reset: resetDraft } = draft
  const [isPreparingPublish, setPreparingPublish] = useState(false)
  const canEditTracks =
    (flow.destination === null ||
      flow.destination.status === 'transfer_prepared') &&
    !flow.isPublishing &&
    !(flow.publishError instanceof AiPublishOutcomeUnknownError) &&
    !isPreparingPublish &&
    !isExpired &&
    flow.refinement === null &&
    flow.refinementActivity === null &&
    !isComposing

  useEffect(() => {
    const previous = previousPendingId.current
    previousPendingId.current = pendingId
    if (pendingId !== null && pendingId !== previous) {
      closeDraft()
      window.requestAnimationFrame(() => reviewHeadingRef.current?.focus())
    }
  }, [pendingId, closeDraft])

  useEffect(() => {
    const previous = previousSettlement.current
    previousSettlement.current = settlement
    if (settlement === previous) {
      return
    }
    if (settlement === 'applied') {
      resetDraft()
      headingRef.current?.focus()
      return
    }
    if (settlement !== 'dismissed') {
      return
    }
    if (reopenAfterDismiss.current) {
      reopenAfterDismiss.current = false
      openDraft()
      return
    }
    window.requestAnimationFrame(() => refineButtonRef.current?.focus())
  }, [settlement, headingRef, openDraft, resetDraft])

  useEffect(() => {
    const hadSurface = hadRefinementSurface.current
    hadRefinementSurface.current = hasRefinementSurface
    if (!hadSurface || hasRefinementSurface) {
      return
    }
    window.requestAnimationFrame(() => {
      const active = document.activeElement
      if (active !== null && active !== document.body) {
        return
      }
      const fallback = refineButtonRef.current ?? headingRef.current
      fallback?.focus()
    })
  }, [hasRefinementSurface, headingRef])

  useEffect(() => {
    if (isComposing) {
      textareaRef.current?.focus()
    }
  }, [isComposing])

  function openComposer() {
    onClearRefinementError()
    draft.open()
  }

  function cancelComposer() {
    onClearRefinementError()
    draft.close()
    window.requestAnimationFrame(() => refineButtonRef.current?.focus())
  }

  function submit() {
    if (rateLimitWaitSeconds !== null || isExpired) {
      return
    }

    const refinement = draft.text.trim()
    if (!refinement) {
      draft.setValidationError(t('ai.refine.required'))
      textareaRef.current?.focus()
      return
    }
    const preservePositions = draft.positionChanges()
    onRefine(
      preservePositions ? { refinement, preservePositions } : { refinement },
    )
  }

  function tryAgain() {
    reopenAfterDismiss.current = true
    onDismiss()
  }

  function keepAccessory(track: TrackDto, position: number) {
    if (draft.locked.has(position)) {
      return (
        <AiRefinementBadge
          tone="kept"
          icon={<Pin aria-hidden className="size-3" />}
          label={t('ai.refine.keptTrack', { track: track.name })}
        >
          {t('ai.refine.kept')}
        </AiRefinementBadge>
      )
    }
    return (
      <label className="inline-flex shrink-0 cursor-pointer items-center gap-2 rounded-full px-2 py-1 text-caption font-semibold text-ink-secondary hover:bg-hover">
        <Checkbox
          checked={draft.selected.has(position)}
          disabled={isRefining || isExpired}
          onChange={() => draft.toggle(position)}
          aria-label={t('ai.refine.keepTrack', { track: track.name })}
        />
        <span aria-hidden>{t('ai.refine.keepLabel')}</span>
      </label>
    )
  }

  return (
    <AiGeneratedPlaylist
      intent={flow.intent}
      result={flow.result}
      title={playlistTitle}
      suggestedTitle={suggestedTitle}
      onTitleChange={onTitleChange}
      isTitleLocked={!showsExpiry || isExpired}
      destination={flow.destination}
      editing={{
        curation,
        canEdit: canEditTracks,
        savedWithAnotherSelection,
        onChange: onCurationChange,
      }}
      mode={mode}
      headingRef={headingRef}
      onStartOver={onStartOver}
      showTracks={flow.refinement?.status !== 'candidate_ready'}
      trackAccessory={isComposing ? keepAccessory : undefined}
      interpretation={interpretation}
      musicExtra={
        flow.refinement ? (
          <AiRefinementReview
            refinement={flow.refinement}
            currentTracks={flow.result.playlist.tracks}
            curation={curation}
            activity={flow.refinementActivity}
            error={
              refinementError
                ? refinementErrorMessage(
                    refinementError,
                    t,
                    'ai.refine.error.settle',
                  )
                : null
            }
            blockedBy={blockedBy}
            headingRef={reviewHeadingRef}
            onApply={onApply}
            onDismiss={onDismiss}
            onTryAgain={tryAgain}
          />
        ) : null
      }
    >
      <p role="status" className="sr-only">
        {statusKey ? t(statusKey) : ''}
      </p>

      {showsExpiry ? (
        <PreviewExpiry
          expiresAt={flow.expiresAt}
          id={expiryId}
          expiredHint={t(expiredHintKey(mode, flow.result.transferAvailable))}
        />
      ) : null}

      {canRefine && !draft.isOpen ? (
        <div className="flex flex-col gap-3 rounded-card border border-divider p-4 sm:flex-row sm:items-center sm:justify-between">
          <div className="min-w-0 space-y-1">
            {settlement === 'applied' ? (
              <p className="flex items-center gap-1.5 text-sm text-ink">
                <CircleCheck
                  aria-hidden
                  className="size-4 shrink-0 text-accent-fg"
                />
                {t('ai.refine.applied')}
              </p>
            ) : null}
            <p className="text-sm leading-relaxed text-ink-secondary">
              {t('ai.refine.openHint')}
            </p>
            {refinementError ? (
              <p role="alert" className="text-sm leading-relaxed text-danger">
                {refinementErrorMessage(
                  refinementError,
                  t,
                  'ai.refine.error.settle',
                )}
              </p>
            ) : null}
          </div>
          <Button
            ref={refineButtonRef}
            type="button"
            variant="secondary"
            className="w-full shrink-0 sm:w-auto"
            disabled={isExpired}
            aria-describedby={blockedBy ?? undefined}
            onClick={openComposer}
          >
            <SlidersHorizontal aria-hidden className="size-4" />
            {t('ai.refine.open')}
          </Button>
        </div>
      ) : null}

      {isComposing ? (
        <AiRefinementComposer
          text={draft.text}
          onTextChange={draft.changeText}
          onSubmit={submit}
          onCancel={cancelComposer}
          isPending={isRefining}
          blockedBy={blockedBy}
          validationError={draft.validationError}
          requestError={
            refinementError && !rateLimitError
              ? refinementErrorMessage(
                  refinementError,
                  t,
                  'ai.refine.error.generic',
                )
              : null
          }
          rateLimitError={rateLimitError}
          rateLimitWaitSeconds={rateLimitWaitSeconds}
          selectedCount={draft.selected.size}
          keptCount={draft.locked.size}
          textareaRef={textareaRef}
        />
      ) : null}

      {showsDetachedError ? (
        <p role="alert" className="text-sm leading-relaxed text-danger">
          {refinementErrorMessage(
            refinementError,
            t,
            'ai.refine.error.generic',
          )}
        </p>
      ) : null}

      {showsPendingNotice ? (
        <p className="rounded-card border border-divider bg-card p-4 text-sm leading-relaxed text-ink-secondary">
          {t('ai.refine.pendingDestination')}
        </p>
      ) : null}

      {showsDestination ? (
        <AiPlaylistDestination
          mode={mode}
          intentKind={flow.intent.kind}
          title={playlistTitle?.trim() || suggestedTitle}
          destination={flow.destination}
          keptPositions={keptPositions(flow.result.playlist.tracks, curation)}
          totalTracks={flow.result.playlist.tracks.length}
          transferAvailable={flow.result.transferAvailable}
          isPublishing={flow.isPublishing}
          publishError={flow.publishError}
          blockedBy={blockedBy}
          onPublish={onPublish}
          onPrepareTransfer={onPrepareTransfer}
          onPreparingChange={setPreparingPublish}
        />
      ) : null}
    </AiGeneratedPlaylist>
  )
}
