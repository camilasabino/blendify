import type { Artist } from '@/lib/api'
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

  return (
    <div className={cn('space-y-3', className)}>
      <ul className="flex flex-wrap gap-2">
        {artists.map((artist) => (
          <RemovableChip
            key={artist.id}
            label={artist.name}
            imageUrl={artist.imageUrl}
            href={toSpotifyUrl(artistSpotifyUrl(artist))}
            linkLabel={t('spotify.openArtist', { name: artist.name })}
            onRemove={() => onRemove(artist.id)}
            removeLabel={t('create.removeArtist', { name: artist.name })}
          />
        ))}
      </ul>
      <ProviderCredits spotify />
    </div>
  )
}
