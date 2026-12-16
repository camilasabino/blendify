import { useEffect, useRef, useState } from 'react'
import type { RecipeArtwork } from '@melofuse/contracts'
import { api } from '@/lib/api'

const EMPTY_ARTWORK: RecipeArtwork = { artists: {}, tracks: {} }

export function useRecipeArtwork({
  active,
  scopeKey,
  artistIds,
  trackIds,
}: {
  active: boolean
  scopeKey: string | null
  artistIds: readonly string[]
  trackIds: readonly string[]
}): RecipeArtwork {
  const [artwork, setArtwork] = useState<RecipeArtwork>(EMPTY_ARTWORK)
  const artistIdsRef = useRef(artistIds)
  const trackIdsRef = useRef(trackIds)
  const requestId = useRef(0)
  const completed = useRef(new Map<string, RecipeArtwork>())
  artistIdsRef.current = artistIds
  trackIdsRef.current = trackIds

  useEffect(() => {
    if (!active || !scopeKey) {
      setArtwork(EMPTY_ARTWORK)
      return
    }

    const saved = completed.current.get(scopeKey)
    if (saved) {
      setArtwork(saved)
      return
    }

    const requestedArtists = [...artistIdsRef.current]
    const requestedTracks = [...trackIdsRef.current]
    if (requestedArtists.length === 0 && requestedTracks.length === 0) {
      setArtwork(EMPTY_ARTWORK)
      return
    }

    const current = ++requestId.current
    const controller = new AbortController()
    setArtwork(EMPTY_ARTWORK)
    void api
      .lookupRecipeArtwork(
        { artistIds: requestedArtists, trackIds: requestedTracks },
        controller.signal,
      )
      .then((result) => {
        if (requestId.current !== current) {
          return
        }
        const next = {
          artists: pickImages(requestedArtists, result.artists),
          tracks: pickImages(requestedTracks, result.tracks),
        }
        completed.current.set(scopeKey, next)
        setArtwork(next)
      })
      .catch((error: unknown) => {
        if (requestId.current !== current || controller.signal.aborted) {
          return
        }
        if (isAbortError(error)) {
          return
        }
        completed.current.set(scopeKey, EMPTY_ARTWORK)
        setArtwork(EMPTY_ARTWORK)
      })

    return () => {
      controller.abort()
      requestId.current += 1
    }
  }, [active, scopeKey])

  return artwork
}

function pickImages(
  ids: readonly string[],
  images: Readonly<Record<string, string>>,
): Record<string, string> {
  const picked: Record<string, string> = {}
  for (const id of ids) {
    const image = images[id]
    if (image?.startsWith('https://')) {
      picked[id] = image
    }
  }
  return picked
}

function isAbortError(error: unknown): boolean {
  return error instanceof DOMException && error.name === 'AbortError'
}
