import { useQueries, useQueryClient } from '@tanstack/react-query'
import type { PlaylistCovers, PlaylistLibraryPage } from '@blendify/contracts'
import { api } from '@/lib/api'

const COVERS_STALE_TIME_MS = 5 * 60_000

export function useLibraryCovers(
  pages: readonly PlaylistLibraryPage[],
): Readonly<Record<string, string>> {
  return useQueries({
    queries: pages.map((page) => {
      const ids = page.playlists
        .filter((playlist) => playlist.spotifyId)
        .map((playlist) => playlist.id)
      return {
        queryKey: ['playlists', 'covers', ids],
        queryFn: () => api.getPlaylistCovers(ids),
        enabled: ids.length > 0,
        staleTime: COVERS_STALE_TIME_MS,
        retry: false,
      }
    }),
    combine: (results): Record<string, string> =>
      Object.assign({}, ...results.map((result) => result.data?.covers)),
  })
}

export function useCachedLibraryCovers(): Readonly<Record<string, string>> {
  const queryClient = useQueryClient()
  const cached = queryClient.getQueriesData<PlaylistCovers>({
    queryKey: ['playlists', 'covers'],
  })
  return Object.assign({}, ...cached.map(([, data]) => data?.covers))
}
