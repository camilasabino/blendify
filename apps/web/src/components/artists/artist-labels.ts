import type { Artist } from '@/lib/api'
import { normalizeArtistName } from '@/lib/utils'

export function homonymRank(
  artists: readonly Artist[],
  id: string,
): { position: number; total: number } | null {
  const target = artists.find((artist) => artist.id === id)
  if (!target) {
    return null
  }
  const key = normalizeArtistName(target.name)
  const homonyms = artists.filter((artist) => normalizeArtistName(artist.name) === key)
  if (homonyms.length === 1) {
    return null
  }
  return { position: homonyms.indexOf(target) + 1, total: homonyms.length }
}

export function artistLabels(artists: readonly Artist[]): Map<string, string> {
  return new Map(
    artists.map((artist) => {
      const rank = homonymRank(artists, artist.id)
      return [artist.id, rank ? `${artist.name} (${rank.position})` : artist.name]
    }),
  )
}
