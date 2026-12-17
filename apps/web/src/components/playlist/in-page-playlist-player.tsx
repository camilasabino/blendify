import {
  useCallback,
  useEffectEvent,
  useId,
  useLayoutEffect,
  useRef,
  useState,
} from 'react'
import type { TrackDto } from '@melofuse/contracts'
import { TrackTitle } from '@/components/brand/explicit-badge'
import type { TrackRowAction } from '@/components/playlist/curated-tracks'
import { TrackSpotifyLink } from '@/components/playlist/generated-track-list'
import { TrackListToggle } from '@/components/playlist/track-list-disclosure'
import { occurrenceKeys } from '@/components/playlist/track-curation'
import { useSpotifyEmbedController } from '@/hooks/use-spotify-embed-controller'
import { useTrackListDisclosure } from '@/hooks/use-track-list-disclosure'
import { useT } from '@/i18n/use-t'
import { spotifyEmbedSrc } from '@/lib/spotify-iframe-api'
import {
  cn,
  focusRing,
  formatCreditedArtists,
  formatDuration,
} from '@/lib/utils'

const playerShellClass =
  'overflow-hidden rounded-panel border border-divider bg-charcoal-900 shadow-[0_20px_60px_-28px_rgb(0_0_0_/_0.85)]'

const embedAllow =
  'autoplay; clipboard-write; encrypted-media; fullscreen; picture-in-picture'

export function InPagePlaylistPlayer({
  tracks,
  spotifyId = null,
  active = true,
  rowAction,
}: Readonly<{
  tracks: TrackDto[]
  spotifyId?: string | null
  active?: boolean
  rowAction?: TrackRowAction
}>) {
  const t = useT()
  const list = tracks.filter((track) => track.id && track.name)
  const keys = occurrenceKeys(list)
  const [loadedTrack, setLoadedTrack] = useState<TrackDto | null>(list[0] ?? null)
  const [playbackHint, setPlaybackHint] = useState<string | null>(null)
  const current = loadedTrack ?? list[0] ?? null
  const selectedIndex = current ? list.indexOf(current) : -1
  const previousList = useRef(list)
  const playlistEmbedId = spotifyId?.trim() || null
  const [seedTrackId] = useState<string | null>(list[0]?.id ?? null)
  const listId = useId()
  const disclosure = useTrackListDisclosure(list)

  const clearPlaybackHint = useCallback(() => {
    setPlaybackHint(null)
  }, [])

  const embed = useSpotifyEmbedController({
    enabled: active && Boolean(seedTrackId),
    seedTrackId,
    onPlaybackConfirmed: clearPlaybackHint,
  })

  const reconcileLoadedTrack = useEffectEvent(() => {
    const previous = previousList.current
    previousList.current = list
    if (!loadedTrack || list.includes(loadedTrack)) {
      return
    }

    const previousIndex = previous.indexOf(loadedTrack)
    if (previousIndex < 0) {
      return
    }
    if (list.length >= previous.length) {
      setLoadedTrack(list[previousIndex] ?? list[0] ?? null)
      return
    }

    const kept = new Set(list)
    const next = previous.slice(previousIndex + 1).find((track) => kept.has(track))
    const replacement =
      next ?? previous.slice(0, previousIndex).findLast((track) => kept.has(track))
    if (!replacement) {
      return
    }
    if (next && embed.isPlaying()) {
      void playTrack(next)
      return
    }
    embed.loadPaused(replacement.id)
    setLoadedTrack(replacement)
    setPlaybackHint(null)
  })

  useLayoutEffect(() => {
    reconcileLoadedTrack()
  }, [tracks])

  async function playTrack(track: TrackDto) {
    setLoadedTrack(track)
    setPlaybackHint(null)

    if (!active || embed.status === 'fallback') {
      return
    }
    if (embed.status !== 'ready') {
      setPlaybackHint(t('preview.embedLoading'))
      return
    }

    const result = await embed.playEntity(track.id)
    if (result === 'unconfirmed') {
      setPlaybackHint(t('preview.embedPlayHint'))
      return
    }
    if (result === 'unavailable') {
      setPlaybackHint(t('preview.embedUnavailable'))
    }
  }

  if (!current) {
    if (!playlistEmbedId) {
      return null
    }

    return (
      <div className={playerShellClass}>
        <iframe
          title={t('preview.publishedPlayer')}
          src={spotifyEmbedSrc('playlist', playlistEmbedId)}
          width="100%"
          height={352}
          allow={embedAllow}
          loading="lazy"
          className="block border-0"
        />
      </div>
    )
  }

  const showFallback =
    embed.status === 'fallback' || embed.status === 'unavailable'

  return (
    <div className={playerShellClass}>
      {/*
        Spotify owns the embed chrome (logo, overflow menu, Play on Spotify).
        Melofuse does not intercept those controls. Official iFrame API options
        only cover uri/url, width, height, and theme — not hiding native links.
      */}
      <div className="relative bg-[#121212]">
        <div
          ref={embed.containerRef}
          className={cn('min-h-[152px] w-full', showFallback && 'hidden')}
          data-spotify-embed-host=""
        />
        {showFallback ? (
          <iframe
            key={current.id}
            title={current.name}
            src={spotifyEmbedSrc('track', current.id)}
            width="100%"
            height={152}
            allow={embedAllow}
            className="block border-0"
          />
        ) : null}
      </div>
      {playbackHint ? (
        <p
          role="status"
          className="border-t border-divider px-3 py-2 text-xs text-ink-muted"
        >
          {playbackHint}
        </p>
      ) : null}
      <ol id={listId} className="border-t border-divider">
        {disclosure.visible.map((track, trackIndex) => {
          const selected = trackIndex === selectedIndex
          return (
            <li
              key={keys[trackIndex]}
              className={cn('flex items-center gap-1', selected && 'bg-accent-soft')}
            >
              <button
                type="button"
                onClick={() => {
                  void playTrack(track)
                }}
                aria-current={selected ? 'true' : undefined}
                className={cn(
                  'flex min-w-0 flex-1 items-center gap-3 px-3 py-2.5 text-left transition-colors',
                  focusRing,
                  !selected && 'hover:bg-hover',
                )}
              >
                <span className="w-6 shrink-0 text-right text-xs tabular-nums text-ink-muted">
                  {trackIndex + 1}
                </span>
                <span className="min-w-0 flex-1">
                  <TrackTitle
                    name={track.name}
                    explicit={track.explicit}
                    className={cn(
                      'text-sm',
                      selected ? 'text-accent-fg' : 'text-ink',
                    )}
                  />
                  <span
                    className="block truncate text-xs text-ink-muted"
                    title={formatCreditedArtists(track)}
                  >
                    {formatCreditedArtists(track)}
                    {track.albumName ? ` · ${track.albumName}` : ''}
                  </span>
                </span>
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
      {disclosure.collapsible ? (
        <TrackListToggle
          expanded={disclosure.expanded}
          total={list.length}
          controls={listId}
          onToggle={disclosure.toggle}
        />
      ) : null}
    </div>
  )
}
