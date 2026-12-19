import { useEffect, useMemo, useState } from 'react'
import { useMutation, useQuery } from '@tanstack/react-query'
import { Plus, RefreshCw } from 'lucide-react'
import {
  api,
  getApiErrorMessage,
  type Artist,
  type SimilarArtistSuggestion,
} from '@/lib/api'
import { artistLabels } from '@/components/artists/artist-labels'
import { LastFmArtistLink } from '@/components/brand/lastfm-link'
import { ProviderCredits } from '@/components/brand/provider-credits'
import { SeedChip } from '@/components/ui/chip'
import { FieldError } from '@/components/ui/feedback'
import { Spinner } from '@/components/ui/spinner'
import { useSuggestionSeed } from '@/hooks/use-suggestion-seed'
import { useT } from '@/i18n/use-t'
import { lastFmArtistUrl } from '@/lib/lastfm'
import { cn, focusRing, normalizeArtistName } from '@/lib/utils'

const PAGE_SIZE = 8

type ArtistSimilarProps = Readonly<{
  selected: Artist[]
  max: number
  onSelect: (artist: Artist) => void
  enabled?: boolean
  className?: string
}>

function mergeSimilarBatch(
  prev: SimilarArtistSuggestion[],
  batch: SimilarArtistSuggestion[],
  selectedNames: Set<string>,
  page: number,
): SimilarArtistSuggestion[] {
  const nextBatch = batch.filter(
    (artist) => !selectedNames.has(normalizeArtistName(artist.name)),
  )
  if (page === 0) {
    return nextBatch
  }
  const seen = new Set(prev.map((artist) => normalizeArtistName(artist.name)))
  return [
    ...prev,
    ...nextBatch.filter(
      (artist) => !seen.has(normalizeArtistName(artist.name)),
    ),
  ]
}

function ExploreSeedPicker({
  selected,
  seedId,
  onSetSeedId,
}: Readonly<{
  selected: Artist[]
  seedId: string
  onSetSeedId: (id: string) => void
}>) {
  const t = useT()
  if (selected.length <= 1) {
    return null
  }
  const labels = artistLabels(selected)
  return (
    <div className="flex flex-wrap items-center gap-1.5">
      <span className="type-caption text-ink-muted">
        {t('artist.exploreSeedHint')}
      </span>
      {selected.map((artist) => (
        <SeedChip
          key={artist.id}
          active={artist.id === seedId}
          onClick={() => onSetSeedId(artist.id)}
        >
          {labels.get(artist.id)}
        </SeedChip>
      ))}
    </div>
  )
}

function SimilarSuggestionsList({
  suggestions,
  resolvingName,
  resolvePending,
  onResolve,
}: Readonly<{
  suggestions: SimilarArtistSuggestion[]
  resolvingName: string | null
  resolvePending: boolean
  onResolve: (name: string) => void
}>) {
  const t = useT()
  if (suggestions.length === 0) {
    return null
  }
  return (
    <ul className="flex flex-wrap gap-2">
      {suggestions.map((artist) => {
        const busy = resolvingName === artist.name
        return (
          <li
            key={`${artist.mbid ?? artist.name}`}
            className="flex min-w-0 max-w-full items-center gap-0.5"
          >
            <button
              type="button"
              disabled={resolvePending}
              onClick={() => onResolve(artist.name)}
              aria-label={t('create.addSuggestion', { name: artist.name })}
              className={cn(
                'group inline-flex min-h-9 min-w-0 items-center gap-2 rounded-full border border-divider bg-field px-3.5 py-1.5 text-left text-sm text-ink transition-colors',
                'hover:border-control-hover hover:bg-hover',
                'disabled:cursor-wait disabled:opacity-60',
                focusRing,
              )}
            >
              <span className="truncate tracking-tight">
                {artist.name}
              </span>
              {busy ? (
                <Spinner size="sm" className="shrink-0" />
              ) : (
                <Plus aria-hidden className="size-3.5 shrink-0 text-accent-fg" />
              )}
            </button>
            <LastFmArtistLink name={artist.name} url={artist.url} />
          </li>
        )
      })}
    </ul>
  )
}

function SuggestMoreButton({
  hasMore,
  fetching,
  onLoadMore,
}: Readonly<{
  hasMore: boolean
  fetching: boolean
  onLoadMore: () => void
}>) {
  const t = useT()
  return (
    <button
      type="button"
      disabled={fetching || !hasMore}
      onClick={onLoadMore}
      className={cn(
        'inline-flex min-h-8 items-center gap-2 rounded-control text-sm font-medium text-accent-fg transition-colors hover:text-accent-hover disabled:opacity-50',
        focusRing,
      )}
    >
      {fetching ? (
        <Spinner size="sm" />
      ) : (
        <RefreshCw aria-hidden className="size-3.5" />
      )}
      {hasMore ? t('artist.suggestMore') : t('artist.exploreExhausted')}
    </button>
  )
}

export function ArtistSimilarSuggestions({
  selected,
  max,
  onSelect,
  enabled = true,
  className,
}: ArtistSimilarProps) {
  const t = useT()
  const atLimit = selected.length >= max
  const [page, setPage] = useState(0)
  const [items, setItems] = useState<SimilarArtistSuggestion[]>([])
  const [resolveError, setResolveError] = useState<string | null>(null)
  const { seed, setSeedId } = useSuggestionSeed(selected)
  const seedName = seed?.name

  const selectedNames = useMemo(
    () => new Set(selected.map((artist) => normalizeArtistName(artist.name))),
    [selected],
  )

  useEffect(() => {
    setPage(0)
    setItems([])
    setResolveError(null)
  }, [seedName])

  const excludeNames = useMemo(
    () => selected.map((artist) => artist.name),
    [selected],
  )

  const similarQuery = useQuery({
    queryKey: ['artists', 'similar', seedName, page, excludeNames.join('|')],
    queryFn: () => {
      if (!seedName) {
        return Promise.resolve({
          artists: [] as SimilarArtistSuggestion[],
          hasMore: false,
          source: 'lastfm' as const,
        })
      }
      return api.similarArtists(seedName, {
        excludeNames,
        offset: page * PAGE_SIZE,
        limit: PAGE_SIZE,
      })
    },
    enabled: enabled && Boolean(seedName) && !atLimit,
    staleTime: 120_000,
    retry: false,
  })

  useEffect(() => {
    const batch = similarQuery.data?.artists
    if (!batch) {
      return
    }
    setItems((prev) => mergeSimilarBatch(prev, batch, selectedNames, page))
  }, [similarQuery.data, page, selectedNames])

  const resolveMutation = useMutation({
    mutationFn: async (name: string) => {
      const { artists } = await api.resolveArtists([name], 'suggestion')
      return artists[0] ?? null
    },
    onMutate: () => setResolveError(null),
    onSuccess: (artist) => {
      if (!artist) {
        setResolveError(t('artist.exploreResolveError'))
        return
      }
      onSelect(artist)
    },
    onError: (error) => {
      setResolveError(
        getApiErrorMessage(error, t, 'artist.exploreResolveError'),
      )
    },
  })

  const suggestions = items.filter(
    (artist) => !selectedNames.has(normalizeArtistName(artist.name)),
  )
  const hasMore = similarQuery.data?.hasMore ?? false
  const resolvingName = resolveMutation.isPending
    ? (resolveMutation.variables ?? null)
    : null
  const showLoadMore = hasMore || suggestions.length > 0
  const emptyLabel =
    page > 0 ? t('artist.exploreExhausted') : t('artist.exploreEmpty')

  if (!enabled || selected.length === 0 || atLimit || !seed) {
    return null
  }

  return (
    <div
      className={cn(
        'space-y-3',
        className,
      )}
    >
      <div className="space-y-1">
        <h3 className="type-label text-ink">
          {selected.length > 1
            ? t('create.suggestions')
            : t('create.suggestionsFor', {
                name: artistLabels(selected).get(seed.id) ?? seed.name,
              })}
        </h3>
        <p className="type-caption text-ink-muted">
          {t('create.suggestionsHint')}
        </p>
      </div>

      <ExploreSeedPicker
        selected={selected}
        seedId={seed.id}
        onSetSeedId={setSeedId}
      />

      {similarQuery.isLoading ? (
        <div className="flex items-center gap-2 py-2 text-ink-muted">
          <Spinner size="sm" />
          {t('common.loading')}
        </div>
      ) : null}

      {similarQuery.isError ? (
        <FieldError>
          {getApiErrorMessage(similarQuery.error, t, 'artist.exploreError')}
        </FieldError>
      ) : null}

      {resolveError ? (
        <FieldError role="alert">{resolveError}</FieldError>
      ) : null}

      {!similarQuery.isLoading && suggestions.length === 0 ? (
        <p className="text-ink-muted">{emptyLabel}</p>
      ) : null}

      <SimilarSuggestionsList
        suggestions={suggestions}
        resolvingName={resolvingName}
        resolvePending={resolveMutation.isPending}
        onResolve={(name) => resolveMutation.mutate(name)}
      />

      {showLoadMore ? (
        <SuggestMoreButton
          hasMore={hasMore}
          fetching={similarQuery.isFetching}
          onLoadMore={() => setPage((p) => p + 1)}
        />
      ) : null}

      <ProviderCredits lastFmHref={lastFmArtistUrl(seed.name)} />
    </div>
  )
}
