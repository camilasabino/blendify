import type { Artist } from '@/lib/api'
import { artistLabels } from '@/components/artists/artist-labels'
import { ProviderCredits } from '@/components/brand/provider-credits'
import { RemovableChip } from '@/components/ui/chip'
import { useT } from '@/i18n/use-t'
import { artistSpotifyUrl } from '@/lib/spotify-links'
import { cn, toSpotifyUrl } from '@/lib/utils'

type ArtistChipListProps = Readonly<{
  artists: Artist[]
  onRemove: (id: string) => void
  className?: string
}>

export function ArtistChipList({
  artists,
  onRemove,
  className,
}: ArtistChipListProps) {
  const t = useT()

  if (artists.length === 0) {
    return null
  }

  const labels = artistLabels(artists)

  return (
    <div className={cn('space-y-3', className)}>
      <ul className="flex flex-wrap gap-2">
        {artists.map((artist) => {
          const label = labels.get(artist.id) ?? artist.name
          return (
            <RemovableChip
              key={artist.id}
              label={label}
              imageUrl={artist.imageUrl}
              href={toSpotifyUrl(artistSpotifyUrl(artist))}
              linkLabel={t('spotify.openArtist', { name: label })}
              onRemove={() => onRemove(artist.id)}
              removeLabel={t('create.removeArtist', { name: label })}
            />
          )
        })}
      </ul>
      <ProviderCredits spotify />
    </div>
  )
}
