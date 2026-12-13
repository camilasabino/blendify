import { useId, useState } from 'react'
import { Link } from 'react-router-dom'
import { useQuery } from '@tanstack/react-query'
import { ArrowRight } from 'lucide-react'
import type { PlaylistSummary } from '@blendify/contracts'
import { useGenreLabel } from '@/components/genres/genre-labels'
import {
  libraryDisplayTitle,
  libraryKindKey,
} from '@/components/playlist/library-list-helpers'
import { SpotifyArtwork } from '@/components/brand/spotify-artwork'
import { PlaylistCoverFallback } from '@/components/playlist/playlist-cover-fallback'
import { useCachedLibraryCovers } from '@/hooks/use-library-covers'
import { useT } from '@/i18n/use-t'
import { api } from '@/lib/api'
import { LIBRARY_PATH } from '@/lib/app-routes'
import { formatSongCount } from '@/lib/song-count'
import { cn, focusRing } from '@/lib/utils'

const RECENT_PLAYLIST_COUNT = 3

function RecentPlaylistCover({
  id,
  imageUrl,
}: Readonly<{ id: string; imageUrl: string | undefined }>) {
  const [failedUrl, setFailedUrl] = useState<string | null>(null)

  if (!imageUrl || imageUrl === failedUrl) {
    return <PlaylistCoverFallback id={id} />
  }

  return (
    <SpotifyArtwork
      src={imageUrl}
      loading="lazy"
      className="size-14"
      onError={() => setFailedUrl(imageUrl)}
    />
  )
}

function RecentPlaylistRow({
  playlist,
  coverUrl,
}: Readonly<{ playlist: PlaylistSummary; coverUrl: string | undefined }>) {
  const t = useT()
  const genreLabel = useGenreLabel()
  const title = libraryDisplayTitle(playlist, t, genreLabel)

  return (
    <li className="flex min-w-0 items-center gap-4 rounded-card border border-divider bg-card p-3.5">
      <RecentPlaylistCover id={playlist.id} imageUrl={coverUrl} />
      <div className="min-w-0">
        <p className="truncate text-control font-semibold text-ink" title={title}>
          {title}
        </p>
        <p className="type-caption tabular-nums text-ink-secondary">
          {t(libraryKindKey(playlist.kind))} · {formatSongCount(playlist.trackCount, t)}
        </p>
      </div>
    </li>
  )
}

export function RecentPlaylists() {
  const t = useT()
  const headingId = useId()
  const covers = useCachedLibraryCovers()
  const { data } = useQuery({
    queryKey: ['playlists', 'recent', RECENT_PLAYLIST_COUNT],
    queryFn: () => api.listPlaylists({ limit: RECENT_PLAYLIST_COUNT, offset: 0 }),
    retry: false,
  })

  if (!data || data.playlists.length === 0) {
    return null
  }

  return (
    <section aria-labelledby={headingId} className="space-y-4">
      <div className="flex items-center justify-between gap-4">
        <h2 id={headingId} className="type-title text-ink">
          {t('home.recentTitle')}
        </h2>
        <Link
          to={LIBRARY_PATH}
          className={cn(
            'inline-flex min-h-9 items-center gap-1.5 rounded-full text-control text-link hover:underline',
            focusRing,
          )}
        >
          {t('home.recentViewAll')}
          <ArrowRight aria-hidden className="size-4" />
        </Link>
      </div>
      <ul className="m-0 grid list-none gap-3 p-0 md:grid-cols-3">
        {data.playlists.map((playlist) => (
          <RecentPlaylistRow
            key={playlist.id}
            playlist={playlist}
            coverUrl={covers[playlist.id]}
          />
        ))}
      </ul>
    </section>
  )
}
