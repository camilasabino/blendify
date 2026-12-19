import { api, getApiErrorMessage, isRequestLimited, isSpotifyRateLimited, type Artist } from '@/lib/api'
import { homonymRank } from '@/components/artists/artist-labels'
import { ProviderCredits } from '@/components/brand/provider-credits'
import { SpotifyLink } from '@/components/brand/spotify-link'
import { SearchCombobox } from '@/components/ui/search-combobox'
import { useT } from '@/i18n/use-t'
import { artistSpotifyUrl } from '@/lib/spotify-links'

type ArtistSearchProps = Readonly<{
  selectedIds: Set<string>
  inputId?: string
  errorId?: string
  onSelect: (artist: Artist) => void
  disabled?: boolean
  className?: string
}>

export function ArtistSearch(props: ArtistSearchProps) {
  const t = useT()

  function homonymPosition(artist: Artist, results: readonly Artist[]) {
    const rank = homonymRank(results, artist.id)
    return rank ? t('search.homonymPosition', rank) : null
  }

  return (
    <SearchCombobox
      queryKey="artists"
      search={async (query) => (await api.searchArtists(query)).artists}
      selectedIds={props.selectedIds}
      onSelect={props.onSelect}
      inputId={props.inputId}
      errorId={props.errorId}
      placeholder={t('search.placeholder')}
      resultsLabel={t('search.artistResults')}
      clearLabel={t('search.clear')}
      emptyLabel={t('search.empty')}
      errorLabel={(error) =>
        isSpotifyRateLimited(error) || isRequestLimited(error)
          ? getApiErrorMessage(error, t, 'search.error')
          : t('search.error')
      }
      disabled={props.disabled}
      className={props.className}
      footer={<ProviderCredits spotify />}
      renderOption={(artist, selected, results) => (
        <>
          {artist.imageUrl ? (
            <img
              src={artist.imageUrl}
              alt=""
              className="size-8 rounded-full object-cover"
            />
          ) : (
            <span
              aria-hidden
              className="flex size-8 items-center justify-center rounded-full bg-selected-strong text-xs text-ink-secondary"
            >
              {artist.name.slice(0, 1)}
            </span>
          )}
          <span className="truncate text-sm text-ink">{artist.name}</span>
          {homonymPosition(artist, results) ? (
            <span className="sr-only">, {homonymPosition(artist, results)}</span>
          ) : null}
          {selected ? (
            <span className="ml-auto shrink-0 type-caption text-ink-muted">
              {t('search.added')}
            </span>
          ) : null}
        </>
      )}
      renderOptionAction={(artist, results) => {
        const position = homonymPosition(artist, results)
        return (
          <SpotifyLink
            href={artistSpotifyUrl(artist)}
            label={t('spotify.openArtist', {
              name: position ? `${artist.name}, ${position}` : artist.name,
            })}
          />
        )
      }}
    />
  )
}
