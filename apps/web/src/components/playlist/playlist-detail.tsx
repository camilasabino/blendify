import type { PlaylistDetail as PlaylistDetailDto } from '@blendify/contracts'
import { useT } from '@/i18n/use-t'
import { SpotifyAttribution } from '@/components/brand/spotify-attribution'
import { PlaylistPreview } from '@/components/playlist/playlist-preview'

export default function PlaylistDetail({
  playlist,
}: Readonly<{
  playlist: Pick<PlaylistDetailDto, 'spotifyId' | 'spotifyUrl' | 'tracks'>
}>) {
  const t = useT()
  return (
    <div className="space-y-3">
      <PlaylistPreview
        mode="embed"
        spotifyId={playlist.spotifyId}
        spotifyUrl={playlist.spotifyUrl}
        tracks={playlist.tracks}
      />
      {playlist.tracks.length > 0 ? (
        <SpotifyAttribution label={t('guestResult.attribution')} />
      ) : null}
    </div>
  )
}
