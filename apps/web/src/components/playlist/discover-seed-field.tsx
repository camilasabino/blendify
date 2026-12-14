import { useState, type ReactNode } from 'react'
import { X } from 'lucide-react'
import type { Artist } from '@/lib/api'
import type { DiscoverTrackSeed } from '@/lib/recipe-reuse'
import { ArtistSearch } from '@/components/artists/artist-search'
import { TrackTitle } from '@/components/brand/explicit-badge'
import { SpotifyArtwork } from '@/components/brand/spotify-artwork'
import { SpotifyLink } from '@/components/brand/spotify-link'
import { TrackSearch } from '@/components/tracks/track-search'
import { Label } from '@/components/ui/label'
import type { useT } from '@/i18n/use-t'
import { artistSpotifyUrl, trackSpotifyUrl } from '@/lib/spotify-links'
import { cn, focusRing, formatCreditedArtists } from '@/lib/utils'

export type DiscoverSeedMode = 'artist' | 'track'

export function DiscoverSeedField({
  seedMode,
  artist,
  track,
  seedSearchId,
  seedErrorId,
  selectedArtistIds,
  selectedTrackIds,
  onSelectArtist,
  onSelectTrack,
  onRemoveArtist,
  onRemoveTrack,
  t,
}: Readonly<{
  seedMode: DiscoverSeedMode
  artist: Artist | null
  track: DiscoverTrackSeed | null
  seedSearchId: string
  seedErrorId?: string
  selectedArtistIds: Set<string>
  selectedTrackIds: Set<string>
  onSelectArtist: (artist: Artist) => void
  onSelectTrack: (track: DiscoverTrackSeed) => void
  onRemoveArtist: () => void
  onRemoveTrack: () => void
  t: ReturnType<typeof useT>
}>) {
  if (seedMode === 'artist') {
    return (
      <div className="space-y-3">
        <Label htmlFor={artist ? undefined : seedSearchId}>
          {t('discover.artist')}
        </Label>
        {artist ? (
          <SelectedSeed
            imageUrl={artist.imageUrl}
            title={artist.name}
            action={
              <SpotifyLink
                href={artistSpotifyUrl(artist)}
                label={t('spotify.openArtist', { name: artist.name })}
              />
            }
            imageRounded
            removeLabel={t('create.removeArtist', { name: artist.name })}
            onRemove={onRemoveArtist}
          />
        ) : (
          <ArtistSearch
            inputId={seedSearchId}
            errorId={seedErrorId}
            selectedIds={selectedArtistIds}
            onSelect={onSelectArtist}
          />
        )}
      </div>
    )
  }
  return (
    <div className="space-y-3">
      <Label htmlFor={track ? undefined : seedSearchId}>
        {t('discover.track')}
      </Label>
      {track ? (
        <SelectedSeed
          imageUrl={track.albumImageUrl}
          title={track.name}
          subtitle={formatCreditedArtists(track)}
          explicit={track.explicit}
          action={
            <SpotifyLink
              href={trackSpotifyUrl(track)}
              label={t('guestResult.openTrackInSpotify', {
                track: track.name,
                artists: formatCreditedArtists(track),
              })}
            />
          }
          removeLabel={t('discover.removeTrack', { name: track.name })}
          onRemove={onRemoveTrack}
        />
      ) : (
        <TrackSearch
          inputId={seedSearchId}
          errorId={seedErrorId}
          selectedIds={selectedTrackIds}
          onSelect={onSelectTrack}
        />
      )}
    </div>
  )
}

export function SeedArtwork({
  imageUrl,
  title,
  rounded,
  className,
  initialClassName,
}: Readonly<{
  imageUrl?: string | null
  title: string
  rounded: boolean
  className: string
  initialClassName: string
}>) {
  const [failedUrl, setFailedUrl] = useState<string | null>(null)
  if (imageUrl && imageUrl !== failedUrl) {
    return (
      <SpotifyArtwork
        src={imageUrl}
        shape={rounded ? 'circle' : 'square'}
        className={className}
        onError={() => setFailedUrl(imageUrl)}
      />
    )
  }
  return (
    <span
      aria-hidden
      className={cn(
        'flex shrink-0 items-center justify-center bg-selected-strong font-display font-semibold text-ink-secondary',
        rounded ? 'rounded-full' : 'rounded-art',
        className,
        initialClassName,
      )}
    >
      {title.trim().slice(0, 1).toUpperCase()}
    </span>
  )
}

function SelectedSeed({
  imageUrl,
  title,
  subtitle,
  explicit,
  action,
  imageRounded = false,
  removeLabel,
  onRemove,
}: Readonly<{
  imageUrl?: string | null
  title: string
  subtitle?: string
  explicit?: boolean
  action?: ReactNode
  imageRounded?: boolean
  removeLabel: string
  onRemove: () => void
}>) {
  return (
    <div className="flex items-center gap-4 rounded-card border border-seed-line bg-accent-soft p-3 sm:p-4">
      <SeedArtwork
        imageUrl={imageUrl}
        title={title}
        rounded={imageRounded}
        className="size-16 sm:size-20"
        initialClassName="text-2xl"
      />
      <div className="min-w-0 flex-1">
        <TrackTitle name={title} explicit={explicit} className="type-title text-ink" />
        {subtitle ? (
          <p className="truncate text-ink-secondary" title={subtitle}>
            {subtitle}
          </p>
        ) : null}
      </div>
      {action}
      <button
        type="button"
        onClick={onRemove}
        className={cn(
          'flex size-10 shrink-0 items-center justify-center rounded-full text-ink-secondary transition-colors hover:bg-hover-strong hover:text-ink',
          focusRing,
        )}
        aria-label={removeLabel}
      >
        <X aria-hidden className="size-4" />
      </button>
    </div>
  )
}
