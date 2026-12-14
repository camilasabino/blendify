import { useEffect, useState } from 'react'
import { useQuery } from '@tanstack/react-query'
import { useNavigate, useSearchParams } from 'react-router-dom'
import type { PlaylistGeneration } from '@blendify/contracts'
import { ApiError } from '@/lib/api-error'
import { api } from '@/lib/api'
import { DISCOVER_PATH, MIX_PATH } from '@/lib/app-routes'
import { reuseSurface, type RecipeReuseSurface } from '@/lib/recipe-reuse'
import { useAuthStore } from '@/stores/auth-store'

export type RecipeReusePhase = 'off' | 'loading' | 'ready' | 'unavailable' | 'error'

const RECIPE_QUERY_KEY = 'playlist-recipe'

export function recipeReuseQueryKey(userId: string | null, playlistId: string | null) {
  return [RECIPE_QUERY_KEY, userId, playlistId] as const
}

export function useRecipeReuse(surface: RecipeReuseSurface) {
  const [params, setParams] = useSearchParams()
  const navigate = useNavigate()
  const rawId = params.get('reuse')?.trim() ?? ''
  const reuseId = rawId.length > 0 ? rawId : null
  const userId = useAuthStore((state) => state.user?.id ?? null)
  const authReady = useAuthStore((state) => state.isInitialized)
  const [suspended, setSuspended] = useState(false)

  const query = useQuery({
    queryKey: recipeReuseQueryKey(userId, reuseId),
    queryFn: () => api.getPlaylist(reuseId!),
    enabled: Boolean(userId && reuseId) && !suspended,
    retry: false,
  })

  useEffect(() => {
    if (!reuseId) {
      setSuspended(false)
    }
  }, [reuseId])

  const detail = query.data?.id === reuseId ? query.data : null
  const mismatched =
    detail !== null && reuseSurface(detail.generation.kind) !== surface

  useEffect(() => {
    if (!detail || !reuseId || !mismatched) {
      return
    }
    const target = reuseSurface(detail.generation.kind)
    navigate(
      {
        pathname: target === 'mix' ? MIX_PATH : DISCOVER_PATH,
        search: `?reuse=${encodeURIComponent(reuseId)}`,
      },
      { replace: true },
    )
  }, [detail, mismatched, navigate, reuseId])

  const generation: PlaylistGeneration | null =
    detail && !mismatched ? detail.generation : null

  let phase: RecipeReusePhase = 'off'
  if (reuseId && !suspended) {
    if (!authReady || (userId && query.isPending)) {
      phase = 'loading'
    } else if (!userId || isUnavailable(query.error) || (query.isSuccess && !detail)) {
      phase = 'unavailable'
    } else if (query.isError) {
      phase = 'error'
    } else if (mismatched || !generation) {
      phase = 'loading'
    } else {
      phase = 'ready'
    }
  }

  function leave() {
    setSuspended(true)
    const next = new URLSearchParams(params)
    next.delete('reuse')
    setParams(next, { replace: true })
  }

  return {
    reuseId: suspended ? null : reuseId,
    userId,
    phase,
    generation: phase === 'ready' ? generation : null,
    leave,
    retry: () => {
      void query.refetch()
    },
  }
}

function isUnavailable(error: unknown): boolean {
  if (!(error instanceof ApiError)) {
    return false
  }
  return (
    error.status === 401 ||
    error.status === 403 ||
    error.status === 404 ||
    error.code === 'PLAYLIST_NOT_FOUND'
  )
}
