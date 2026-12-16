import {
  useEffect,
  useId,
  useMemo,
  useRef,
  useState,
  type KeyboardEvent,
} from 'react'
import { useMutation, useQuery } from '@tanstack/react-query'
import { ExternalLink, Play, RefreshCw, Speaker } from 'lucide-react'
import type {
  PlaybackDeviceDto,
  StartPlaybackRequest,
  TrackDto,
} from '@blendify/contracts'
import { api, ApiError } from '@/lib/api'
import { TrackTitle } from '@/components/brand/explicit-badge'
import type { TrackRowAction } from '@/components/playlist/curated-tracks'
import { TrackSpotifyLink } from '@/components/playlist/generated-track-list'
import { InPagePlaylistPlayer } from '@/components/playlist/in-page-playlist-player'
import { TrackListToggle } from '@/components/playlist/track-list-disclosure'
import { occurrenceKeys } from '@/components/playlist/track-curation'
import {
  segmentGroupClass,
  segmentOptionClass,
} from '@/components/ui/segment-styles'
import { Button, buttonVariants } from '@/components/ui/button'
import { Label } from '@/components/ui/label'
import { Spinner } from '@/components/ui/spinner'
import { useTrackListDisclosure } from '@/hooks/use-track-list-disclosure'
import { useT } from '@/i18n/use-t'
import { getApiErrorMessage } from '@/lib/api-error'
import {
  compatiblePlaybackDevices,
  resolvePlaybackDevice,
  resolvedDeviceId,
  type DeviceResolution,
} from '@/lib/playback-devices'
import { resolveSpotifyUrl } from '@/lib/spotify-links'
import {
  cn,
  fieldFocus,
  focusRing,
  formatCreditedArtists,
  formatDuration,
} from '@/lib/utils'

type ListenMode = 'here' | 'device'

type PlayIntent = { type: 'all' } | { type: 'track'; track: TrackDto }

const LISTEN_MODES: readonly ListenMode[] = ['here', 'device']

type PlaylistPreviewProps = Readonly<{
  tracks?: TrackDto[]
  spotifyId?: string | null
  spotifyUrl?: string | null
  className?: string
  mode?: 'full' | 'embed'
  rowAction?: TrackRowAction
}>

type Translate = ReturnType<typeof useT>

function isDeviceMissingError(error: unknown): boolean {
  if (!(error instanceof ApiError)) {
    return false
  }
  return (
    error.code === 'NO_ACTIVE_DEVICE' ||
    error.code === 'PLAYBACK_NOT_FOUND' ||
    /no active device|device not found/i.test(error.message)
  )
}

function resolvePlayErrorMessage(error: unknown, t: Translate): string {
  if (error instanceof ApiError && isDeviceMissingError(error)) {
    return t('preview.deviceMissing')
  }
  if (error instanceof ApiError) {
    return getApiErrorMessage(error, t, 'preview.playError')
  }
  return t('preview.playError')
}

function OpenSpotifyLink({ href }: Readonly<{ href: string }>) {
  const t = useT()
  return (
    <a
      href={href}
      target="_blank"
      rel="noopener noreferrer"
      className={buttonVariants({ size: 'sm', variant: 'secondary' })}
    >
      <ExternalLink className="size-3.5" />
      {t('create.openSpotify')}
      <span className="sr-only">{t('common.opensNewTab')}</span>
    </a>
  )
}

function DeviceRefreshButton({ onRefresh }: Readonly<{ onRefresh: () => void }>) {
  const t = useT()
  return (
    <Button type="button" size="sm" variant="outline" onClick={onRefresh}>
      <RefreshCw className="size-3.5" />
      {t('preview.deviceRefresh')}
    </Button>
  )
}

function ListenModeTabs({
  value,
  onChange,
  tabId,
  panelId,
}: Readonly<{
  value: ListenMode
  onChange: (mode: ListenMode) => void
  tabId: (mode: ListenMode) => string
  panelId: string
}>) {
  const t = useT()
  const tabRefs = useRef<Partial<Record<ListenMode, HTMLButtonElement | null>>>(
    {},
  )
  const labels: Record<ListenMode, string> = {
    here: t('preview.modeHere'),
    device: t('preview.modeDevice'),
  }

  function handleKeyDown(event: KeyboardEvent<HTMLButtonElement>) {
    const index = LISTEN_MODES.indexOf(value)
    let next: ListenMode | undefined
    if (event.key === 'ArrowRight') {
      next = LISTEN_MODES[(index + 1) % LISTEN_MODES.length]
    } else if (event.key === 'ArrowLeft') {
      next = LISTEN_MODES.at(index - 1)
    } else if (event.key === 'Home') {
      next = LISTEN_MODES[0]
    } else if (event.key === 'End') {
      next = LISTEN_MODES.at(-1)
    }
    if (!next) {
      return
    }
    event.preventDefault()
    onChange(next)
    tabRefs.current[next]?.focus()
  }

  return (
    <div
      className={cn(
        segmentGroupClass,
        'inline-flex items-center gap-0.5 rounded-full',
      )}
      role="tablist"
      aria-label={t('preview.modeLabel')}
    >
      {LISTEN_MODES.map((mode) => {
        const selected = value === mode
        return (
          <button
            key={mode}
            ref={(element) => {
              tabRefs.current[mode] = element
            }}
            id={tabId(mode)}
            type="button"
            role="tab"
            aria-selected={selected}
            aria-controls={panelId}
            tabIndex={selected ? 0 : -1}
            onClick={() => onChange(mode)}
            onKeyDown={handleKeyDown}
            className={cn(
              'rounded-full',
              segmentOptionClass(selected, 'sm'),
              focusRing,
            )}
          >
            {labels[mode]}
          </button>
        )
      })}
    </div>
  )
}

function PlaybackTrackList({
  deviceListId,
  tracks,
  activeUri,
  isPending,
  isSuccess,
  playError,
  playDisabled,
  onPlayTrack,
  collapsible,
  expanded,
  total,
  onToggle,
  rowAction,
}: Readonly<{
  deviceListId: string
  tracks: readonly TrackDto[]
  activeUri: string | null
  isPending: boolean
  isSuccess: boolean
  playError: string | null
  playDisabled: boolean
  onPlayTrack: (track: TrackDto) => void
  collapsible: boolean
  expanded: boolean
  total: number
  onToggle: () => void
  rowAction?: TrackRowAction
}>) {
  const keys = occurrenceKeys(tracks)
  return (
    <div className="overflow-hidden rounded-card border border-divider bg-card">
      <ol id={deviceListId}>
        {tracks.map((track, trackIndex) => {
          const isActive = activeUri === track.uri && isPending
          const isPlaying = activeUri === track.uri && isSuccess && !playError
          return (
            <li
              key={keys[trackIndex]}
              className={cn(
                'flex items-center border-b border-row-line last:border-b-0',
                isPlaying && 'bg-accent-soft',
              )}
            >
              <button
                type="button"
                onClick={() => onPlayTrack(track)}
                disabled={playDisabled || isPending}
                className={cn(
                  'flex min-w-0 flex-1 items-center gap-3 px-3 py-2.5 text-left transition-colors hover:bg-hover disabled:opacity-50',
                  focusRing,
                )}
              >
                <span className="w-6 shrink-0 text-right text-xs tabular-nums text-ink-muted">
                  {trackIndex + 1}
                </span>
                <span className="flex size-7 shrink-0 items-center justify-center rounded-control bg-raised text-accent-fg">
                  {isActive ? (
                    <Spinner size="sm" className="text-current" />
                  ) : (
                    <Play className="size-3.5 fill-current" />
                  )}
                </span>
                <div className="min-w-0 flex-1">
                  <TrackTitle
                    name={track.name}
                    explicit={track.explicit}
                    className="text-sm text-ink"
                  />
                  <p
                    className="truncate text-xs text-ink-muted"
                    title={formatCreditedArtists(track)}
                  >
                    {formatCreditedArtists(track)}
                    {track.albumName ? ` · ${track.albumName}` : ''}
                  </p>
                </div>
                <span
                  className={cn(
                    'shrink-0 text-xs tabular-nums text-ink-muted',
                    rowAction && 'max-sm:hidden',
                  )}
                >
                  {formatDuration(track.durationMs)}
                </span>
              </button>
              <TrackSpotifyLink track={track} />
              {rowAction?.(track)}
            </li>
          )
        })}
      </ol>
      {collapsible ? (
        <TrackListToggle
          expanded={expanded}
          total={total}
          controls={deviceListId}
          onToggle={onToggle}
        />
      ) : null}
    </div>
  )
}

function DeviceTargetControl({
  resolution,
  devices,
  devicesLoading,
  devicesError,
  selectedDeviceId,
  selectId,
  onSelect,
  onRefresh,
  openSpotifyHref,
}: Readonly<{
  resolution: DeviceResolution
  devices: readonly PlaybackDeviceDto[]
  devicesLoading: boolean
  devicesError: boolean
  selectedDeviceId: string | null
  selectId: string
  onSelect: (deviceId: string) => void
  onRefresh: () => void
  openSpotifyHref: string | null
}>) {
  const t = useT()

  if (devicesLoading) {
    return (
      <p className="flex items-center gap-2 text-xs text-ink-muted">
        <Spinner size="sm" />
        {t('preview.deviceLoading')}
      </p>
    )
  }

  if (devicesError) {
    return (
      <div className="space-y-2">
        <p className="text-sm text-warning">{t('preview.deviceLoadError')}</p>
        <DeviceRefreshButton onRefresh={onRefresh} />
      </div>
    )
  }

  if (resolution.status === 'none') {
    return (
      <div className="space-y-2">
        <p className="text-sm text-warning">{t('preview.deviceEmpty')}</p>
        <div className="flex flex-wrap gap-2">
          {openSpotifyHref ? <OpenSpotifyLink href={openSpotifyHref} /> : null}
          <DeviceRefreshButton onRefresh={onRefresh} />
        </div>
      </div>
    )
  }

  const needsSelection =
    resolution.status === 'needs_selection' && !selectedDeviceId
  const selectedName =
    devices.find((device) => device.id === selectedDeviceId)?.name ?? ''

  return (
    <div className="space-y-2">
      <div className="flex flex-wrap items-end gap-2">
        <div className="min-w-[12rem] flex-1 sm:max-w-xs">
          <Label htmlFor={selectId}>{t('preview.deviceLabel')}</Label>
          <select
            id={selectId}
            value={selectedDeviceId ?? ''}
            onChange={(event) => {
              if (event.target.value) {
                onSelect(event.target.value)
              }
            }}
            className={cn(
              'mt-1 flex h-9 w-full min-w-0 rounded-control border border-control bg-field px-3 text-sm text-ink transition-[border-color,box-shadow] duration-150 hover:border-control-hover',
              fieldFocus,
            )}
          >
            {needsSelection ? (
              <option value="">{t('preview.deviceSelectPlaceholder')}</option>
            ) : null}
            {devices.map((device) => (
              <option key={device.id} value={device.id}>
                {device.name}
                {device.isActive ? ` · ${t('preview.deviceActive')}` : ''}
              </option>
            ))}
          </select>
        </div>
        <DeviceRefreshButton onRefresh={onRefresh} />
      </div>
      {needsSelection ? (
        <p className="text-xs text-ink-muted">{t('preview.deviceSelectNeeded')}</p>
      ) : (
        <p className="text-xs text-ink-muted">
          {t('preview.deviceReady', { device: selectedName })}
        </p>
      )}
    </div>
  )
}

export function PlaylistPreview({
  tracks = [],
  spotifyId,
  spotifyUrl,
  className,
  mode = 'full',
  rowAction,
}: PlaylistPreviewProps) {
  const t = useT()
  const tabsId = useId()
  const panelId = `${tabsId}-panel`
  const deviceListId = `${tabsId}-tracks`
  const deviceSelectId = `${tabsId}-device`
  const tabId = (listenMode: ListenMode) => `${tabsId}-tab-${listenMode}`
  const list = useMemo(
    () => tracks.filter((track) => track.id && track.name && track.uri),
    [tracks],
  )
  const embedId = spotifyId?.trim() || null
  const contextUri = embedId ? `spotify:playlist:${embedId}` : undefined
  const playlistOpenUrl = resolveSpotifyUrl('playlist', spotifyUrl, embedId)
  const openSpotifyHref = playlistOpenUrl ?? 'https://open.spotify.com/'
  const hasTracks = list.length > 0
  const canConnect = mode === 'full' && hasTracks
  const [listenMode, setListenMode] = useState<ListenMode>(
    hasTracks ? 'here' : 'device',
  )
  const [activeUri, setActiveUri] = useState<string | null>(null)
  const [playError, setPlayError] = useState<string | null>(null)
  const [status, setStatus] = useState<string | null>(null)
  const [lastIntent, setLastIntent] = useState<PlayIntent | null>(null)
  const [explicitDeviceId, setExplicitDeviceId] = useState<string | null>(null)

  const devicesQuery = useQuery({
    queryKey: ['playback-devices'],
    queryFn: api.listPlaybackDevices,
    enabled: mode === 'full' && listenMode === 'device',
    staleTime: 30_000,
    refetchOnWindowFocus: false,
    retry: false,
  })

  const compatibleDevices = compatiblePlaybackDevices(
    devicesQuery.data?.devices ?? [],
  )
  const resolution = resolvePlaybackDevice(compatibleDevices, explicitDeviceId)
  const deviceId = resolvedDeviceId(resolution)
  const disclosure = useTrackListDisclosure(list)

  useEffect(() => {
    if (!explicitDeviceId) {
      return
    }
    const stillPresent = (devicesQuery.data?.devices ?? []).some(
      (device) => device.id === explicitDeviceId,
    )
    if (devicesQuery.isSuccess && !stillPresent) {
      setExplicitDeviceId(null)
    }
  }, [devicesQuery.data?.devices, devicesQuery.isSuccess, explicitDeviceId])

  const playMutation = useMutation({
    mutationFn: (play: StartPlaybackRequest) => api.playOnSpotify(play),
    onMutate: () => {
      setPlayError(null)
      setStatus(t('preview.playSending'))
    },
    onSuccess: () => {
      setStatus(t('preview.playOpened'))
    },
    onError: (error) => {
      setStatus(null)
      setPlayError(resolvePlayErrorMessage(error, t))
    },
  })

  if (
    activeUri &&
    !playMutation.isPending &&
    !list.some((track) => track.uri === activeUri)
  ) {
    setActiveUri(null)
  }

  if (!hasTracks) {
    return null
  }

  const showSwitcher = canConnect
  const showEmbed = mode === 'embed' || listenMode === 'here'
  const showConnect = canConnect && listenMode === 'device'
  const canStartPlayback =
    Boolean(deviceId) &&
    !devicesQuery.isLoading &&
    !devicesQuery.isError &&
    resolution.status !== 'none'
  const showDeviceStatus = mode === 'full' && listenMode === 'device'

  function startPlay(play: StartPlaybackRequest) {
    if (!deviceId) {
      setPlayError(t('preview.deviceSelectNeeded'))
      return
    }
    playMutation.mutate({
      ...play,
      deviceId,
    })
  }

  function playPlaylist() {
    setActiveUri(null)
    setLastIntent({ type: 'all' })
    if (contextUri) {
      startPlay({ contextUri })
      return
    }
    startPlay({ uris: list.map((track) => track.uri) })
  }

  function playTrack(track: TrackDto) {
    setActiveUri(track.uri)
    setLastIntent({ type: 'track', track })
    if (contextUri) {
      startPlay({ contextUri, offsetUri: track.uri })
      return
    }
    const startIndex = list.findIndex((item) => item.uri === track.uri)
    const sequence =
      startIndex >= 0
        ? list.slice(startIndex)
        : list.filter((item) => item.uri === track.uri)
    startPlay({ uris: sequence.map((item) => item.uri) })
  }

  const retryIntent =
    lastIntent?.type === 'track' && !list.includes(lastIntent.track)
      ? null
      : lastIntent

  function retryPlay() {
    if (!retryIntent) {
      return
    }
    if (retryIntent.type === 'all') {
      playPlaylist()
      return
    }
    playTrack(retryIntent.track)
  }

  function switchMode(next: ListenMode) {
    setListenMode(next)
    setPlayError(null)
    setStatus(null)
    setActiveUri(null)
    playMutation.reset()
  }

  return (
    <div className={cn('space-y-4', className)}>
      {showSwitcher ? (
        <div className="space-y-2">
          <div className="flex flex-wrap items-center justify-between gap-3">
            <ListenModeTabs
              value={listenMode}
              onChange={switchMode}
              tabId={tabId}
              panelId={panelId}
            />
            {listenMode === 'device' ? (
              <Button
                type="button"
                size="sm"
                variant="secondary"
                loading={playMutation.isPending && !activeUri}
                disabled={!canStartPlayback || playMutation.isPending}
                onClick={playPlaylist}
              >
                {!(playMutation.isPending && !activeUri) ? (
                  <Speaker className="size-3.5" />
                ) : null}
                {t('preview.playOnDevice')}
              </Button>
            ) : null}
          </div>
          {listenMode === 'device' ? (
            <p className="max-w-lg text-xs text-ink-muted">
              {t('preview.connectHint')}
            </p>
          ) : null}
        </div>
      ) : null}

      <div
        id={showSwitcher ? panelId : undefined}
        role={showSwitcher ? 'tabpanel' : undefined}
        aria-labelledby={showSwitcher ? tabId(listenMode) : undefined}
        className="space-y-4"
      >
        {showEmbed ? (
          <InPagePlaylistPlayer
            tracks={list}
            spotifyId={embedId}
            active={listenMode === 'here' || mode === 'embed'}
            rowAction={rowAction}
          />
        ) : null}

        {showConnect ? (
          <section className="space-y-3">
            {!showSwitcher ? (
              <div className="space-y-1">
                <p className="type-label text-ink">
                  {t('preview.connectList')}
                </p>
                <p className="max-w-lg text-xs text-ink-muted">
                  {t('preview.connectHint')}
                </p>
              </div>
            ) : null}
            <DeviceTargetControl
              resolution={resolution}
              devices={compatibleDevices}
              devicesLoading={devicesQuery.isPending}
              devicesError={devicesQuery.isError}
              selectedDeviceId={deviceId}
              selectId={deviceSelectId}
              onSelect={setExplicitDeviceId}
              onRefresh={() => {
                void devicesQuery.refetch()
              }}
              openSpotifyHref={openSpotifyHref}
            />
            <PlaybackTrackList
              deviceListId={deviceListId}
              tracks={disclosure.visible}
              activeUri={activeUri}
              isPending={playMutation.isPending}
              isSuccess={playMutation.isSuccess}
              playError={playError}
              playDisabled={!canStartPlayback}
              onPlayTrack={playTrack}
              collapsible={disclosure.collapsible}
              expanded={disclosure.expanded}
              total={list.length}
              onToggle={disclosure.toggle}
              rowAction={rowAction}
            />
          </section>
        ) : null}

        {showDeviceStatus && status && !playError ? (
          <output className="block text-sm text-ink-secondary">{status}</output>
        ) : null}
        {showDeviceStatus && playError ? (
          <output className="block space-y-2">
            <p className="text-sm text-warning">{playError}</p>
            <div className="flex flex-wrap gap-2">
              <OpenSpotifyLink href={openSpotifyHref} />
              {retryIntent && canStartPlayback ? (
                <Button
                  type="button"
                  size="sm"
                  variant="outline"
                  loading={playMutation.isPending}
                  onClick={retryPlay}
                >
                  {t('preview.retryPlay')}
                </Button>
              ) : null}
            </div>
          </output>
        ) : null}
      </div>
    </div>
  )
}
