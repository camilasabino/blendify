import { useCallback, useId, useState } from 'react'
import type { TrackDto } from '@blendify/contracts'
import { TrackTitle } from '@/components/brand/explicit-badge'
import { TrackSpotifyLink } from '@/components/playlist/generated-track-list'
import { TrackListToggle } from '@/components/playlist/track-list-disclosure'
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
}: Readonly<{
  tracks: TrackDto[]
  spotifyId?: string | null
  active?: boolean
}>) {
  const t = useT()
  const list = tracks.filter((track) => track.id && track.name)
  const [index, setIndex] = useState(0)
  const [playbackHint, setPlaybackHint] = useState<string | null>(null)
  const current = list[index] ?? null
  const playlistEmbedId = spotifyId?.trim() || null
  const seedTrackId = list[0]?.id ?? null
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

  async function selectTrack(trackIndex: number) {
    const track = list[trackIndex]
    if (!track) {
      return
    }

    setIndex(trackIndex)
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
          title={t('preview.player')}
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
        Blendify does not intercept those controls. Official iFrame API options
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
          const selected = trackIndex === index
          return (
            <li
              key={`${track.id}-${trackIndex}`}
              className={cn('flex items-center gap-1', selected && 'bg-accent-soft')}
            >
              <button
                type="button"
                onClick={() => {
                  void selectTrack(trackIndex)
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
                <span className="shrink-0 text-xs tabular-nums text-ink-muted">
                  {formatDuration(track.durationMs)}
                </span>
              </button>
              <TrackSpotifyLink track={track} />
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
