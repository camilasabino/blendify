import {
  lazy,
  Suspense,
  useEffect,
  useId,
  useRef,
  useState,
  type ComponentProps,
  type CSSProperties,
  type KeyboardEvent,
  type ReactNode,
  type RefObject,
} from 'react'
import {
  useMutation,
  useQuery,
  useQueryClient,
  type UseQueryResult,
} from '@tanstack/react-query'
import {
  Check,
  ChevronDown,
  Copy,
  ExternalLink,
  MoreHorizontal,
  Music2,
  Pencil,
  Trash2,
} from 'lucide-react'
import {
  PLAYLIST_NAME_MAX_LENGTH,
  type PlaylistDetail as PlaylistDetailDto,
  type PlaylistStatus,
  type PlaylistSummary,
} from '@blendify/contracts'
import { api, ApiError } from '@/lib/api'
import {
  getApiErrorMessage,
  SPOTIFY_PLAYLIST_UNAVAILABLE,
} from '@/lib/api-error'
import type { PendingLibraryConfirm } from '@/components/playlist/library-types'
import {
  libraryDisplayTitle,
  libraryKindKey,
} from '@/components/playlist/library-list-helpers'
import { Button, buttonVariants } from '@/components/ui/button'
import { ErrorState, FieldError } from '@/components/ui/feedback'
import { Input } from '@/components/ui/input'
import { Spinner } from '@/components/ui/spinner'
import { popoverSurfaceClass, usePopover } from '@/hooks/use-popover'
import { useLocaleStore } from '@/i18n/use-locale'
import { SpotifyArtwork } from '@/components/brand/spotify-artwork'
import { useGenreLabel } from '@/components/genres/genre-labels'
import { useT } from '@/i18n/use-t'
import { formatSongCount } from '@/lib/song-count'
import {
  cn,
  copyToClipboard,
  focusRing,
  formatListeningTime,
  formatShortDate,
  toSpotifyUrl,
} from '@/lib/utils'

const PlaylistDetail = lazy(
  () => import('@/components/playlist/playlist-detail'),
)

const badgeBase =
  'inline-flex shrink-0 items-center rounded-control border px-1.5 py-0.5 text-[0.6875rem] font-medium leading-none'

function exceptionalStatus(
  status: PlaylistStatus,
  t: ReturnType<typeof useT>,
): { label: string; className: string } | null {
  if (status === 'PENDING') {
    return {
      label: t('library.statusPending'),
      className: 'border-warning-line bg-warning-soft text-warning',
    }
  }
  if (status === 'FAILED') {
    return {
      label: t('library.statusFailed'),
      className: 'border-danger-line bg-danger-soft text-danger',
    }
  }
  return null
}

function itemBorderClass(selecting: boolean, selected: boolean) {
  if (selecting && selected) {
    return 'border-accent-line bg-accent-soft'
  }
  if (selecting) {
    return 'border-control hover:border-control-hover hover:bg-hover'
  }
  return 'border-divider'
}

function LibraryItemCover({
  imageUrl,
  href,
  label,
}: Readonly<{
  imageUrl: string | undefined
  href: string | null | undefined
  label: string
}>) {
  const [failedUrl, setFailedUrl] = useState<string | null>(null)
  const showImage = Boolean(imageUrl) && imageUrl !== failedUrl
  const frame = (
    <div className="flex size-14 shrink-0 items-center justify-center overflow-hidden rounded-[4px] bg-charcoal-700 lg:rounded-[8px]">
      {showImage && imageUrl ? (
        <SpotifyArtwork
          src={imageUrl}
          className="size-full"
          loading="lazy"
          onError={() => setFailedUrl(imageUrl)}
        />
      ) : (
        <Music2 aria-hidden className="size-6 text-cream-500" />
      )}
    </div>
  )
  const url = showImage ? toSpotifyUrl(href) : null
  if (!url) {
    return frame
  }
  return (
    <a
      href={url}
      target="_blank"
      rel="noopener noreferrer"
      aria-label={label}
      title={label}
      className={cn('shrink-0 rounded-[4px] lg:rounded-[8px]', focusRing)}
    >
      {frame}
    </a>
  )
}

function LibraryItemRenameField({
  nameDraft,
  onDraftChange,
  onSubmit,
  onCancel,
  saving,
  error,
}: Readonly<{
  nameDraft: string
  onDraftChange: (value: string) => void
  onSubmit: () => void
  onCancel: () => void
  saving: boolean
  error: string | null
}>) {
  const t = useT()
  const errorId = useId()
  return (
    <div className="flex max-w-md flex-wrap gap-2">
      <Input
        value={nameDraft}
        maxLength={PLAYLIST_NAME_MAX_LENGTH}
        aria-label={t('library.nameLabel')}
        aria-invalid={error ? true : undefined}
        aria-describedby={error ? errorId : undefined}
        onChange={(event) => onDraftChange(event.target.value)}
        onKeyDown={(event) => {
          if (event.key === 'Enter' && !event.nativeEvent.isComposing) {
            event.preventDefault()
            onSubmit()
          }
          if (event.key === 'Escape') {
            onCancel()
          }
        }}
        autoFocus
      />
      <Button size="sm" loading={saving} onClick={onSubmit}>
        {t('library.save')}
      </Button>
      <Button size="sm" variant="ghost" disabled={saving} onClick={onCancel}>
        {t('common.cancel')}
      </Button>
      <FieldError id={errorId} role="alert" className="basis-full">
        {error}
      </FieldError>
    </div>
  )
}

function LibraryItemMeta({
  playlist,
  title,
  renaming,
  selecting,
  nameDraft,
  onDraftChange,
  onSubmitRename,
  onCancelRename,
  renamePending,
  renameError,
}: Readonly<{
  playlist: PlaylistSummary
  title: string
  renaming: boolean
  selecting: boolean
  nameDraft: string
  onDraftChange: (value: string) => void
  onSubmitRename: () => void
  onCancelRename: () => void
  renamePending: boolean
  renameError: string | null
}>) {
  const t = useT()
  const locale = useLocaleStore((state) => state.locale)
  const showRename = renaming && !selecting
  const status = exceptionalStatus(playlist.status, t)
  const details = [
    formatShortDate(playlist.createdAt, locale),
    formatSongCount(playlist.trackCount, t),
    playlist.totalDurationMs > 0
      ? formatListeningTime(playlist.totalDurationMs)
      : null,
  ]
    .filter(Boolean)
    .join(' · ')

  return (
    <>
      {showRename ? (
        <LibraryItemRenameField
          nameDraft={nameDraft}
          onDraftChange={onDraftChange}
          onSubmit={onSubmitRename}
          onCancel={onCancelRename}
          saving={renamePending}
          error={renameError}
        />
      ) : (
        <h3
          className="truncate font-sans text-base font-semibold text-cream-50"
          title={playlist.name}
        >
          {title}
        </h3>
      )}
      <div className="flex flex-wrap items-center gap-x-2 gap-y-1">
        <span className={cn(badgeBase, 'border-divider bg-card text-cream-200')}>
          {t(libraryKindKey(playlist.kind))}
        </span>
        {status ? (
          <span className={cn(badgeBase, status.className)}>{status.label}</span>
        ) : null}
        <span className="text-xs tabular-nums text-cream-400">{details}</span>
      </div>
    </>
  )
}

const menuItemClass =
  'flex w-full items-center gap-2 px-3 py-2 text-left text-sm transition-colors hover:bg-hover focus-visible:bg-hover focus-visible:outline-2 focus-visible:-outline-offset-2 focus-visible:outline-focus'

function LibraryItemMenu({
  id,
  panelRef,
  panelStyle,
  placement,
  onKeyDown,
  playlist,
  copied,
  onCopyLink,
  onStartRename,
  onAskConfirm,
}: Readonly<{
  id: string
  panelRef: RefObject<HTMLUListElement | null>
  panelStyle: CSSProperties
  placement: string | undefined
  onKeyDown: (event: KeyboardEvent) => void
  playlist: PlaylistSummary
  copied: boolean
  onCopyLink: () => void
  onStartRename: () => void
  onAskConfirm: (confirm: PendingLibraryConfirm) => void
}>) {
  const t = useT()
  const showSpotifyActions = Boolean(playlist.spotifyUrl)
  const showPurge = Boolean(playlist.spotifyId)

  return (
    <ul
      ref={panelRef}
      id={id}
      role="menu"
      tabIndex={-1}
      aria-label={t('library.more')}
      data-popover-panel
      data-placement={placement}
      style={panelStyle}
      onKeyDown={onKeyDown}
      className={cn(popoverSurfaceClass, 'w-56 rounded-card py-1')}
    >
      {showSpotifyActions ? (
        <>
          <li>
            <button
              type="button"
              role="menuitem"
              tabIndex={-1}
              data-popover-item
              className={cn(menuItemClass, 'text-cream-100')}
              onClick={onCopyLink}
            >
              {copied ? (
                <Check aria-hidden className="size-3.5" />
              ) : (
                <Copy aria-hidden className="size-3.5" />
              )}
              {copied ? t('library.copied') : t('library.copy')}
            </button>
          </li>
          <li>
            <button
              type="button"
              role="menuitem"
              tabIndex={-1}
              data-popover-item
              className={cn(menuItemClass, 'text-cream-100')}
              onClick={onStartRename}
            >
              <Pencil aria-hidden className="size-3.5" />
              {t('library.rename')}
            </button>
          </li>
        </>
      ) : null}
      <li>
        <button
          type="button"
          role="menuitem"
          tabIndex={-1}
          data-popover-item
          className={cn(menuItemClass, 'text-cream-200')}
          onClick={() => onAskConfirm({ kind: 'delete', playlist })}
        >
          <Trash2 aria-hidden className="size-3.5" />
          {t('library.removeFromLibrary')}
        </button>
      </li>
      {showPurge ? (
        <li>
          <button
            type="button"
            role="menuitem"
            tabIndex={-1}
            data-popover-item
            className={cn(menuItemClass, 'text-danger')}
            onClick={() => onAskConfirm({ kind: 'purge', playlist })}
          >
            <Trash2 aria-hidden className="size-3.5" />
            {t('library.purgeSpotify')}
          </button>
        </li>
      ) : null}
    </ul>
  )
}

function LibraryItemActions({
  spotifyUrl,
  canPreview,
  previewOpen,
  previewId,
  onTogglePreview,
  menuOpen,
  menuId,
  onToggleMenu,
  menuRef,
  menuTriggerRef,
  menu,
}: Readonly<{
  spotifyUrl: string | null
  canPreview: boolean
  previewOpen: boolean
  previewId: string
  onTogglePreview: () => void
  menuOpen: boolean
  menuId: string
  onToggleMenu: () => void
  menuRef: RefObject<HTMLDivElement | null>
  menuTriggerRef: RefObject<HTMLButtonElement | null>
  menu: ReactNode
}>) {
  const t = useT()
  return (
    <div ref={menuRef} className="relative flex items-center gap-1.5">
      {canPreview ? (
        <Button
          size="sm"
          variant="ghost"
          aria-expanded={previewOpen}
          aria-controls={previewOpen ? previewId : undefined}
          onClick={onTogglePreview}
        >
          {previewOpen ? t('preview.hide') : t('preview.show')}
          <ChevronDown
            aria-hidden
            className={cn(
              'size-3.5 transition-transform motion-reduce:transition-none',
              previewOpen && 'rotate-180',
            )}
          />
        </Button>
      ) : null}
      {toSpotifyUrl(spotifyUrl) ? (
        <a
          href={toSpotifyUrl(spotifyUrl) ?? undefined}
          target="_blank"
          rel="noopener noreferrer"
          className={cn(buttonVariants({ size: 'sm', variant: 'secondary' }))}
        >
          <ExternalLink aria-hidden className="size-3.5" />
          {t('library.openSpotify')}
        </a>
      ) : null}
      <Button
        ref={menuTriggerRef}
        size="sm"
        variant="ghost"
        aria-label={t('library.more')}
        aria-expanded={menuOpen}
        aria-controls={menuOpen ? menuId : undefined}
        onClick={onToggleMenu}
        className={cn('w-8 px-0', menuOpen && 'bg-hover text-cream-50')}
      >
        <MoreHorizontal aria-hidden className="size-4" />
      </Button>
      {menuOpen ? menu : null}
    </div>
  )
}

function PreviewSpinner() {
  return (
    <div className="flex justify-center py-8">
      <Spinner />
    </div>
  )
}

function LibraryItemPlayer({
  playlist,
}: Readonly<{
  playlist: ComponentProps<typeof PlaylistDetail>['playlist']
}>) {
  return (
    <Suspense fallback={<PreviewSpinner />}>
      <PlaylistDetail playlist={playlist} />
    </Suspense>
  )
}

function LibraryItemPreviewError({
  playlist,
  error,
  onRetry,
}: Readonly<{
  playlist: PlaylistSummary
  error: unknown
  onRetry: () => void
}>) {
  const t = useT()
  const unavailable =
    error instanceof ApiError && error.code === SPOTIFY_PLAYLIST_UNAVAILABLE

  return (
    <div className="space-y-4">
      <ErrorState
        message={getApiErrorMessage(error, t, 'library.tracksError')}
        messageRole="alert"
        retryLabel={t('common.retry')}
        onRetry={unavailable ? undefined : onRetry}
      />
      {unavailable ? null : (
        <LibraryItemPlayer
          playlist={{
            spotifyId: playlist.spotifyId,
            spotifyUrl: playlist.spotifyUrl,
            tracks: [],
          }}
        />
      )}
    </div>
  )
}

function LibraryItemPreviewPanel({
  id,
  playlist,
  detailQuery,
}: Readonly<{
  id: string
  playlist: PlaylistSummary
  detailQuery: UseQueryResult<PlaylistDetailDto>
}>) {
  function content() {
    if (detailQuery.data) {
      return <LibraryItemPlayer playlist={detailQuery.data} />
    }
    if (detailQuery.isError) {
      return (
        <LibraryItemPreviewError
          playlist={playlist}
          error={detailQuery.error}
          onRetry={() => void detailQuery.refetch()}
        />
      )
    }
    return <PreviewSpinner />
  }

  return (
    <div id={id} className="mt-4 border-t border-divider pt-4">
      {content()}
    </div>
  )
}

export function LibraryItem({
  playlist,
  coverUrl,
  selecting,
  selected,
  onToggleSelect,
  onAskConfirm,
}: Readonly<{
  playlist: PlaylistSummary
  coverUrl?: string
  selecting: boolean
  selected: boolean
  onToggleSelect: (id: string) => void
  onAskConfirm: (confirm: PendingLibraryConfirm) => void
}>) {
  const t = useT()
  const genreLabel = useGenreLabel()
  const queryClient = useQueryClient()
  const [renaming, setRenaming] = useState(false)
  const [nameDraft, setNameDraft] = useState(playlist.name)
  const [copied, setCopied] = useState(false)
  const [previewOpen, setPreviewOpen] = useState(false)
  const menu = usePopover<HTMLUListElement>({ align: 'end' })
  const { open: menuOpen, setOpen: setMenuOpen } = menu
  const menuId = useId()
  const previewId = useId()
  const canPreview = Boolean(playlist.spotifyId)

  useEffect(() => setNameDraft(playlist.name), [playlist.name])

  useEffect(() => {
    if (!selecting) {
      return
    }
    setMenuOpen(false)
    setPreviewOpen(false)
    setRenaming(false)
  }, [selecting, setMenuOpen])


  const detailQuery = useQuery({
    queryKey: ['playlists', 'detail', playlist.id],
    queryFn: () => api.getPlaylist(playlist.id),
    enabled: previewOpen && canPreview && !selecting,
    retry: false,
  })
  const renameInFlight = useRef(false)
  const rename = useMutation({
    mutationFn: (name: string) => api.renamePlaylist(playlist.id, name),
    onSuccess: () => {
      finishRename()
      void queryClient.invalidateQueries({ queryKey: ['playlists'] })
    },
    onSettled: () => {
      renameInFlight.current = false
    },
  })

  function finishRename() {
    setRenaming(false)
    menu.triggerRef.current?.focus()
  }

  function cancelRename() {
    if (renameInFlight.current) {
      return
    }
    rename.reset()
    finishRename()
  }

  function changeNameDraft(value: string) {
    setNameDraft(value)
    if (rename.isError) {
      rename.reset()
    }
  }

  function submitRename() {
    if (renameInFlight.current) {
      return
    }
    const next = nameDraft.trim()
    if (!next || next === playlist.name) {
      finishRename()
      setNameDraft(playlist.name)
      return
    }
    renameInFlight.current = true
    rename.mutate(next)
  }

  async function copyLink() {
    if (!playlist.spotifyUrl) {
      return
    }
    if (await copyToClipboard(playlist.spotifyUrl)) {
      setCopied(true)
      window.setTimeout(() => setCopied(false), 1_600)
    }
  }

  const title = libraryDisplayTitle(playlist, t, genreLabel)
  const cover = (
    <LibraryItemCover
      imageUrl={coverUrl}
      href={selecting ? null : playlist.spotifyUrl}
      label={t('spotify.openPlaylist', { name: title })}
    />
  )
  const meta = (
    <LibraryItemMeta
      playlist={playlist}
      title={title}
      renaming={renaming}
      selecting={selecting}
      nameDraft={nameDraft}
      onDraftChange={changeNameDraft}
      onSubmitRename={submitRename}
      onCancelRename={cancelRename}
      renamePending={rename.isPending}
      renameError={rename.isError ? t('library.renameError') : null}
    />
  )

  return (
    <li
      className={cn(
        'animate-fade-up rounded-card border bg-card p-4 transition-colors',
        itemBorderClass(selecting, selected),
      )}
    >
      <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between sm:gap-4">
        {selecting ? (
          <button
            type="button"
            onClick={() => onToggleSelect(playlist.id)}
            className={cn(
              'flex min-w-0 flex-1 items-center gap-3 rounded-control text-left',
              focusRing,
            )}
            aria-pressed={selected}
            aria-label={t('library.selectItem', { name: title })}
          >
            <input
              type="checkbox"
              checked={selected}
              readOnly
              tabIndex={-1}
              className="pointer-events-none size-4 shrink-0 accent-amber-500"
              aria-hidden
            />
            {cover}
            <div className="min-w-0 flex-1 space-y-1.5">{meta}</div>
          </button>
        ) : (
          <div className="flex min-w-0 flex-1 items-center gap-3">
            {cover}
            <div className="min-w-0 flex-1 space-y-1.5">{meta}</div>
          </div>
        )}

        {!selecting ? (
          <LibraryItemActions
            spotifyUrl={playlist.spotifyUrl}
            canPreview={canPreview}
            previewOpen={previewOpen}
            previewId={previewId}
            onTogglePreview={() => setPreviewOpen((open) => !open)}
            menuOpen={menuOpen}
            menuId={menuId}
            onToggleMenu={menu.toggle}
            menuRef={menu.rootRef}
            menuTriggerRef={menu.triggerRef}
            menu={
              <LibraryItemMenu
                id={menuId}
                panelRef={menu.panelRef}
                panelStyle={menu.panelStyle}
                placement={menu.placement}
                onKeyDown={menu.onPanelKeyDown}
                playlist={playlist}
                copied={copied}
                onCopyLink={() => void copyLink()}
                onStartRename={() => {
                  setMenuOpen(false)
                  setRenaming(true)
                }}
                onAskConfirm={(confirm) => {
                  menu.close()
                  onAskConfirm(confirm)
                }}
              />
            }
          />
        ) : null}
      </div>
      {!selecting && previewOpen && canPreview ? (
        <LibraryItemPreviewPanel
          id={previewId}
          playlist={playlist}
          detailQuery={detailQuery}
        />
      ) : null}
    </li>
  )
}
