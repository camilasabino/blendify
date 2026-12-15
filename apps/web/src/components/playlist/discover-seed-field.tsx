import { useState } from 'react'
import { X } from 'lucide-react'
import type { Artist } from '@/lib/api'
import type { DiscoverTrackSeed } from '@/lib/recipe-reuse'
import { ArtistSearch } from '@/components/artists/artist-search'
import { ExplicitBadge } from '@/components/brand/explicit-badge'
import { SpotifyArtwork } from '@/components/brand/spotify-artwork'
import { SpotifyLogo } from '@/components/brand/spotify-mark'
import { TrackSearch } from '@/components/tracks/track-search'
import { Label } from '@/components/ui/label'
import type { useT } from '@/i18n/use-t'
import { artistSpotifyUrl, trackSpotifyUrl } from '@/lib/spotify-links'
import { cn, focusRing, formatCreditedArtists, toSpotifyUrl } from '@/lib/utils'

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
            href={artistSpotifyUrl(artist)}
            linkLabel={t('spotify.openArtist', { name: artist.name })}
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
          href={trackSpotifyUrl(track)}
          linkLabel={t('guestResult.openTrackInSpotify', {
            track: track.name,
            artists: formatCreditedArtists(track),
          })}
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

export function SeedTitle({
  name,
  explicit,
  href,
  linkLabel,
  className,
}: Readonly<{
  name: string
  explicit?: boolean
  href?: string | null
  linkLabel?: string
  className?: string
}>) {
  const url = toSpotifyUrl(href)
  return (
    <span className={cn('block min-w-0 break-words', className)}>
      {url ? (
        <a
          href={url}
          target="_blank"
          rel="noopener noreferrer"
          aria-label={linkLabel}
          className={cn(
            'rounded-sm underline-offset-4 hover:underline',
            focusRing,
          )}
        >
          {name}
        </a>
      ) : (
        name
      )}
      {explicit ? (
        <>
          {' '}
          <span className="inline-flex align-middle font-sans">
            <ExplicitBadge explicit />
          </span>
        </>
      ) : null}
    </span>
  )
}

function SelectedSeed({
  imageUrl,
  title,
  subtitle,
  explicit,
  href,
  linkLabel,
  imageRounded = false,
  removeLabel,
  onRemove,
}: Readonly<{
  imageUrl?: string | null
  title: string
  subtitle?: string
  explicit?: boolean
  href: string | null
  linkLabel: string
  imageRounded?: boolean
  removeLabel: string
  onRemove: () => void
}>) {
  return (
    <div className="@container space-y-3">
      <div className="grid grid-cols-[3rem_minmax(0,1fr)_auto] items-center gap-x-2 rounded-card border border-seed-line bg-accent-soft p-2.5 @min-[17rem]:grid-cols-[3.5rem_minmax(0,1fr)_auto] @min-[17rem]:gap-x-3 @min-[17rem]:p-3 @min-[30rem]:grid-cols-[5rem_minmax(0,1fr)_auto] @min-[30rem]:gap-x-4 @min-[30rem]:p-4">
        <SeedArtwork
          imageUrl={imageUrl}
          title={title}
          rounded={imageRounded}
          className="size-12 @min-[17rem]:size-14 @min-[30rem]:size-20"
          initialClassName="text-2xl"
        />
        <div className="min-w-0">
          <SeedTitle
            name={title}
            explicit={explicit}
            href={href}
            linkLabel={linkLabel}
            className="font-display text-xl font-semibold leading-tight text-ink @min-[30rem]:type-title"
          />
          {subtitle ? (
            <p className="break-words text-sm text-ink-secondary @min-[30rem]:text-base">
              {subtitle}
            </p>
          ) : null}
        </div>
        <button
          type="button"
          onClick={onRemove}
          className={cn(
            '-mr-2 flex size-10 shrink-0 items-center justify-center rounded-full text-ink-secondary transition-colors hover:bg-hover-strong hover:text-ink @min-[17rem]:mr-0',
            focusRing,
          )}
          aria-label={removeLabel}
        >
          <X aria-hidden className="size-4" />
        </button>
      </div>
      <div className="flex justify-end">
        <SpotifyLogo />
      </div>
    </div>
  )
}
