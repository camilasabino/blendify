import { useQuery } from '@tanstack/react-query'
import { api } from '@/lib/api'

export const RECENT_PLAYLIST_COUNT = 3

export function useRecentPlaylists(enabled = true) {
  return useQuery({
    queryKey: ['playlists', 'recent', RECENT_PLAYLIST_COUNT],
    queryFn: () => api.listPlaylists({ limit: RECENT_PLAYLIST_COUNT, offset: 0 }),
    retry: false,
    enabled,
  })
}
