import { Fragment } from 'react'
import { useQuery } from '@tanstack/react-query'
import { ProviderCredits } from '@/components/brand/provider-credits'
import { GenreIcon } from '@/components/genres/genre-icon'
import { useGenreLabel } from '@/components/genres/genre-labels'
import {
  buildLibraryRecipeItems,
  libraryRecipeSeeds,
  type LibraryRecipeSeed,
} from '@/components/playlist/library-recipe-items'
import { RecipeSeeds } from '@/components/playlist/recipe-panel'
import { RecipeSummary } from '@/components/playlist/recipe-summary'
import type { StackSeed } from '@/components/playlist/seed-stack'
import { ErrorState } from '@/components/ui/feedback'
import { LoadingState } from '@/components/ui/spinner'
import { recipeReuseQueryKey } from '@/hooks/use-recipe-reuse'
import { useT } from '@/i18n/use-t'
import { api } from '@/lib/api'
import { cn, focusRing } from '@/lib/utils'
import { useAuthStore } from '@/stores/auth-store'

function LinkedSeedNames({
  seeds,
}: Readonly<{ seeds: readonly LibraryRecipeSeed[] }>) {
  return (
    <>
      {seeds.map((seed, index) => (
        <Fragment key={seed.id}>
          {index > 0 ? ', ' : null}
          {seed.link ? (
            <a
              href={seed.link.href}
              target="_blank"
              rel="noopener noreferrer"
              aria-label={seed.link.label}
              className={cn(
                'rounded-sm underline-offset-4 hover:underline',
                focusRing,
              )}
            >
              {seed.name}
            </a>
          ) : (
            seed.name
          )}
        </Fragment>
      ))}
    </>
  )
}

export function LibraryRecipePanel({
  playlistId,
}: Readonly<{ playlistId: string }>) {
  const t = useT()
  const genreLabel = useGenreLabel()
  const userId = useAuthStore((state) => state.user?.id ?? null)
  const query = useQuery({
    queryKey: recipeReuseQueryKey(userId, playlistId),
    queryFn: () => api.getPlaylist(playlistId),
    enabled: Boolean(userId),
    retry: false,
    staleTime: Number.POSITIVE_INFINITY,
  })

  if (!userId || query.isError || (query.isFetched && !query.data)) {
    return (
      <ErrorState
        message={t('library.recipeError')}
        messageRole="alert"
        retryLabel={t('common.retry')}
        onRetry={() => {
          void query.refetch()
        }}
      />
    )
  }

  if (!query.data) {
    return <LoadingState label={t('library.recipeLoading')} />
  }

  const generation = query.data.generation
  const seeds = libraryRecipeSeeds(generation, t, genreLabel)
  const names = seeds.map((seed) => seed.name).join(', ')
  const stack: StackSeed[] = seeds.map((seed) => ({
    id: seed.id,
    name: seed.name,
    imageUrl: seed.imageUrl,
    artwork: seed.artwork,
    icon: seed.genre ? (
      <GenreIcon
        name={seed.genre.name}
        id={seed.genre.id}
        className="size-full bg-transparent"
        iconClassName="size-5"
      />
    ) : undefined,
  }))
  const stackLabel =
    generation.kind === 'genre_mix'
      ? t('recipe.stackGenres', { names })
      : generation.kind === 'artist_mix'
        ? t('recipe.stackArtists', { names })
        : names

  return (
    <div className="space-y-4">
      <RecipeSeeds
        seeds={stack}
        names={names}
        namesContent={
          seeds.some((seed) => seed.link) ? (
            <LinkedSeedNames seeds={seeds} />
          ) : undefined
        }
        stackLabel={stackLabel}
        emptyHint={t('recipe.emptySeed')}
        ringClassName="ring-card"
      />
      <RecipeSummary
        items={buildLibraryRecipeItems(query.data, t)}
        layout="compact"
        className="sm:grid-cols-2 sm:gap-x-10 sm:[&>div]:border-t-0 sm:[&>div]:pt-0 [&_dd]:[overflow-wrap:anywhere]"
      />
      {generation.kind === 'genre_mix' ? null : <ProviderCredits spotify />}
    </div>
  )
}
