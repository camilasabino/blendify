import { useQuery } from '@tanstack/react-query'
import { buildLibraryRecipeItems } from '@/components/playlist/library-recipe-items'
import { RecipeSummary } from '@/components/playlist/recipe-summary'
import { useGenreLabel } from '@/components/genres/genre-labels'
import { ErrorState } from '@/components/ui/feedback'
import { LoadingState } from '@/components/ui/spinner'
import { recipeReuseQueryKey } from '@/hooks/use-recipe-reuse'
import { useT } from '@/i18n/use-t'
import { api } from '@/lib/api'
import { useAuthStore } from '@/stores/auth-store'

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

  return (
    <RecipeSummary
      items={buildLibraryRecipeItems(query.data, t, genreLabel)}
      className="[&_dd]:[overflow-wrap:anywhere]"
    />
  )
}
