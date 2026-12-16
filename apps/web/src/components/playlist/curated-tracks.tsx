import {
  Fragment,
  useEffect,
  useId,
  useMemo,
  useRef,
  useState,
  type ReactNode,
} from 'react'
import { Check, ListX, RotateCcw, Undo2, X } from 'lucide-react'
import type { TrackDto, TrackOccurrence } from '@melofuse/contracts'
import { Button } from '@/components/ui/button'
import { useT } from '@/i18n/use-t'
import { formatSongCount } from '@/lib/song-count'
import { cn, focusRing, formatCreditedArtists } from '@/lib/utils'
import {
  UNCURATED,
  canRemoveTrack,
  curatedTracks,
  lastRemovedTrack,
  occurrenceKeys,
  removeTrack,
  undoRemoval,
  type TrackCuration,
} from './track-curation'

export type TrackEditing = Readonly<{
  curation: TrackCuration
  canEdit: boolean
  savedWithAnotherSelection?: boolean
  onChange: (curation: TrackCuration) => void
}>

export type TrackRowAction = (track: TrackDto) => ReactNode

export type CuratedTrackView = Readonly<{
  tracks: TrackDto[]
  rowAction?: TrackRowAction
}>

const REMOVE_BUTTON_SELECTOR = '[data-track-remove]'

function TrackRemoveButton({
  track,
  isLastTrack,
  lastTrackHintId,
  onRemove,
}: Readonly<{
  track: TrackDto
  isLastTrack: boolean
  lastTrackHintId: string
  onRemove: () => void
}>) {
  const t = useT()
  return (
    <button
      type="button"
      data-track-remove=""
      aria-label={t('curation.removeTrack', {
        track: track.name,
        artists: formatCreditedArtists(track),
      })}
      aria-disabled={isLastTrack || undefined}
      aria-describedby={isLastTrack ? lastTrackHintId : undefined}
      title={isLastTrack ? t('curation.lastTrack') : undefined}
      onClick={(event) => {
        event.stopPropagation()
        if (!isLastTrack) {
          onRemove()
        }
      }}
      className={cn(
        'me-1 inline-flex size-10 shrink-0 items-center justify-center rounded-control text-ink-secondary transition-colors sm:size-9',
        isLastTrack
          ? 'cursor-not-allowed opacity-40'
          : 'hover:bg-danger-soft hover:text-danger',
        focusRing,
      )}
    >
      <X aria-hidden className="size-4" />
    </button>
  )
}

export function CuratedTracks({
  tracks,
  editing,
  children,
}: Readonly<{
  tracks: readonly TrackDto[]
  editing: TrackEditing | null
  children: (view: CuratedTrackView) => ReactNode
}>) {
  const t = useT()
  const lastTrackHintId = useId()
  const containerRef = useRef<HTMLDivElement>(null)
  const undoRef = useRef<HTMLButtonElement>(null)
  const editToggleRef = useRef<HTMLButtonElement>(null)
  const pendingFocus = useRef<number | 'undo' | 'toggle' | null>(null)
  const [isEditing, setIsEditing] = useState(false)
  const [announcement, setAnnouncement] = useState('')
  const curation = editing?.curation ?? UNCURATED
  const canEdit = editing?.canEdit ?? false
  const isEditMode = isEditing && canEdit
  const curated = useMemo(() => curatedTracks(tracks, curation), [tracks, curation])
  const occurrences = useMemo(
    () => new Map(curated.map(({ track, occurrence }) => [track, occurrence])),
    [curated],
  )
  const isLastTrack = !canRemoveTrack(tracks, curation)
  const removedCount = curation.removed.length
  const lastRemoved = lastRemovedTrack(tracks, curation)
  const resultKey = useMemo(() => occurrenceKeys(tracks).join('|'), [tracks])

  useEffect(() => {
    const target = pendingFocus.current
    pendingFocus.current = null
    if (target === null) {
      return
    }
    if (target === 'undo') {
      undoRef.current?.focus()
      return
    }
    if (target === 'toggle') {
      editToggleRef.current?.focus()
      return
    }
    const buttons =
      containerRef.current?.querySelectorAll<HTMLButtonElement>(REMOVE_BUTTON_SELECTOR) ?? []
    const next = buttons[Math.min(target, buttons.length - 1)]
    if (next) {
      next.focus()
    } else {
      undoRef.current?.focus()
    }
  }, [curation, isEditMode])

  function change(next: TrackCuration, message: string) {
    if (!editing || next === curation) {
      return
    }
    editing.onChange(next)
    setAnnouncement(message)
  }

  function remove(track: TrackDto, occurrence: TrackOccurrence) {
    const next = removeTrack(tracks, curation, occurrence)
    pendingFocus.current = curated.findIndex((entry) => entry.track === track)
    change(
      next,
      t('curation.removedAnnouncement', {
        track: track.name,
        songs: formatSongCount(curated.length - 1, t),
      }),
    )
  }

  function undo() {
    if (!lastRemoved) {
      return
    }
    pendingFocus.current = removedCount > 1 ? 'undo' : 'toggle'
    change(undoRemoval(curation), t('curation.undoneAnnouncement', { track: lastRemoved.name }))
  }

  function restoreAll() {
    pendingFocus.current = 'toggle'
    change(UNCURATED, t('curation.restoredAnnouncement'))
  }

  const rowAction: TrackRowAction | undefined = isEditMode
    ? (track) => {
        const occurrence = occurrences.get(track)
        return occurrence ? (
          <TrackRemoveButton
            track={track}
            isLastTrack={isLastTrack}
            lastTrackHintId={lastTrackHintId}
            onRemove={() => remove(track, occurrence)}
          />
        ) : null
      }
    : undefined

  return (
    <div ref={containerRef} className="space-y-3">
      {canEdit ? (
        <div className="flex flex-wrap items-center justify-between gap-x-3 gap-y-2">
          <p className="min-h-5 text-sm text-ink-secondary">
            {removedCount > 0
              ? t(removedCount === 1 ? 'curation.removedOne' : 'curation.removedMany', {
                  count: removedCount,
                })
              : null}
          </p>
          <div className="flex flex-wrap items-center gap-1.5">
            {removedCount > 0 && lastRemoved ? (
              <>
                <Button
                  ref={undoRef}
                  type="button"
                  size="sm"
                  variant="ghost"
                  aria-label={t('curation.undoLabel', { track: lastRemoved.name })}
                  onClick={undo}
                >
                  <Undo2 aria-hidden className="size-3.5" />
                  {t('curation.undo')}
                </Button>
                <Button type="button" size="sm" variant="ghost" onClick={restoreAll}>
                  <RotateCcw aria-hidden className="size-3.5" />
                  {t('curation.restoreAll')}
                </Button>
              </>
            ) : null}
            <Button
              ref={editToggleRef}
              type="button"
              size="sm"
              variant={isEditMode ? 'secondary' : 'outline'}
              aria-pressed={isEditMode}
              onClick={() => setIsEditing((value) => !value)}
            >
              {isEditMode ? (
                <Check aria-hidden className="size-3.5" />
              ) : (
                <ListX aria-hidden className="size-3.5" />
              )}
              {isEditMode ? t('curation.done') : t('curation.edit')}
            </Button>
          </div>
        </div>
      ) : null}
      {editing?.savedWithAnotherSelection ? (
        <p role="alert" className="text-sm leading-relaxed text-ink-secondary">
          {t('curation.savedWithAnotherSelection')}
        </p>
      ) : null}
      {isEditMode && isLastTrack ? (
        <p id={lastTrackHintId} className="text-xs text-ink-muted">
          {t('curation.lastTrack')}
        </p>
      ) : null}
      <p role="status" className="sr-only">
        {announcement}
      </p>
      <Fragment key={resultKey}>
        {children({ tracks: curated.map(({ track }) => track), rowAction })}
      </Fragment>
    </div>
  )
}
