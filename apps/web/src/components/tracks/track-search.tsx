import type { TrackDto } from '@blendify/contracts'
import { api, getApiErrorMessage, isRequestLimited, isSpotifyRateLimited } from '@/lib/api'
import { TrackTitle } from '@/components/brand/explicit-badge'
import { SpotifyArtwork } from '@/components/brand/spotify-artwork'
import { SpotifyAttribution } from '@/components/brand/spotify-attribution'
import { SpotifyLink } from '@/components/brand/spotify-link'
import { SearchCombobox } from '@/components/ui/search-combobox'
import { useT } from '@/i18n/use-t'
import { trackSpotifyUrl } from '@/lib/spotify-links'
import { formatCreditedArtists, formatDuration } from '@/lib/utils'

type TrackSearchProps = Readonly<{
  selectedIds: Set<string>
  inputId?: string
  errorId?: string
  onSelect: (track: TrackDto) => void
  disabled?: boolean
  className?: string
}>

export function TrackSearch(props: TrackSearchProps) {
  const t = useT()

  return (
    <SearchCombobox
      queryKey="tracks"
      search={async (query) => (await api.searchTracks(query)).tracks}
      selectedIds={props.selectedIds}
      onSelect={props.onSelect}
      inputId={props.inputId}
      errorId={props.errorId}
      placeholder={t('search.trackPlaceholder')}
      resultsLabel={t('search.trackResults')}
      clearLabel={t('search.clear')}
      emptyLabel={t('search.trackEmpty')}
      errorLabel={(error) =>
        isSpotifyRateLimited(error) || isRequestLimited(error)
          ? getApiErrorMessage(error, t, 'search.trackError')
          : t('search.trackError')
      }
      disabled={props.disabled}
      className={props.className}
      footer={<SpotifyAttribution label={t('attribution.searchResults')} />}
      renderOption={(track, selected) => (
        <>
          {track.albumImageUrl ? (
            <SpotifyArtwork src={track.albumImageUrl} className="size-9" />
          ) : (
            <span className="flex size-9 shrink-0 items-center justify-center rounded bg-charcoal-600 text-xs text-cream-200">
              {track.name.slice(0, 1)}
            </span>
          )}
          <span className="min-w-0 flex-1">
            <TrackTitle
              name={track.name}
              explicit={track.explicit}
              className="text-sm text-cream-50"
            />
            <span
              className="block truncate text-xs text-cream-400"
              title={formatCreditedArtists(track)}
            >
              {formatCreditedArtists(track)}
            </span>
          </span>
          <span className="shrink-0 text-xs tabular-nums text-cream-500">
            {formatDuration(track.durationMs)}
          </span>
          {selected ? (
            <span className="shrink-0 text-xs text-cream-400">
              {t('search.added')}
            </span>
          ) : null}
        </>
      )}
      renderOptionAction={(track) => (
        <SpotifyLink
          href={trackSpotifyUrl(track)}
          label={t('guestResult.openTrackInSpotify', {
            track: track.name,
            artists: formatCreditedArtists(track),
          })}
        />
      )}
    />
  )
}
