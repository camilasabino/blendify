import { Clock } from 'lucide-react'
import { GeneratedTrackList } from '@/components/playlist/generated-track-list'
import { RecipeSummary } from '@/components/playlist/recipe-summary'
import { SeedStack } from '@/components/playlist/seed-stack'
import {
  SAMPLE_COVER_URL,
  SAMPLE_MIX_SEEDS,
  SAMPLE_PLAYLIST_DURATION_MS,
  SAMPLE_PLAYLIST_NAME,
  SAMPLE_PLAYLIST_SONG_COUNT,
  SAMPLE_TRACKS,
} from '@/components/sample/sample-music'
import { StatusBadge } from '@/components/ui/feedback'
import { useT } from '@/i18n/use-t'
import { formatSongCount } from '@/lib/song-count'
import { formatListeningTime } from '@/lib/utils'

const SAMPLE_SONGS_PER_ARTIST = 10

export function LandingPreview() {
  const t = useT()
  const seedNames = SAMPLE_MIX_SEEDS.map((seed) => seed.name)
  const playlistName = SAMPLE_PLAYLIST_NAME

  return (
    <figure className="m-0 w-full max-w-144 space-y-3">
      <div
        inert
        className="grid gap-6 rounded-feature border border-divider bg-panel p-5 shadow-panel sm:p-6 md:grid-cols-[10rem_minmax(0,1fr)]"
      >
        <div className="space-y-5">
          <div className="space-y-3">
            <p className="text-label text-ink-secondary">{t('discover.stepSeed')}</p>
            <SeedStack
              seeds={SAMPLE_MIX_SEEDS}
              size={44}
              label={seedNames.join(', ')}
              ringClassName="ring-panel"
            />
            <ul className="m-0 list-none space-y-1 p-0">
              {seedNames.map((name) => (
                <li key={name} className="truncate text-control font-semibold text-ink">
                  {name}
                </li>
              ))}
            </ul>
          </div>
          <RecipeSummary
            layout="compact"
            items={[
              { label: t('create.reach'), value: t('create.mix.balanced') },
              {
                label: t('create.tracksPerArtist'),
                value: t('create.perArtist', { songs: SAMPLE_SONGS_PER_ARTIST }),
              },
              { label: t('create.order'), value: t('create.order.random') },
            ]}
          />
        </div>

        <div className="min-w-0 space-y-4">
          <StatusBadge tone="accent" icon={Clock}>
            {t('spotifyPreview.eyebrow')}
          </StatusBadge>
          <div className="flex items-center gap-3">
            <img
              src={SAMPLE_COVER_URL}
              alt=""
              width={64}
              height={64}
              className="size-16 shrink-0 rounded-art object-cover"
            />
            <div className="min-w-0">
              <p className="type-heading text-ink">{playlistName}</p>
              <p className="type-caption tabular-nums text-ink-secondary">
                {formatSongCount(SAMPLE_PLAYLIST_SONG_COUNT, t)} ·{' '}
                {formatListeningTime(SAMPLE_PLAYLIST_DURATION_MS)}
              </p>
            </div>
          </div>
          <GeneratedTrackList tracks={SAMPLE_TRACKS} label={playlistName} />
        </div>
      </div>
      <figcaption className="text-right text-caption text-ink-muted">
        {t('landing.exampleNote')}
      </figcaption>
    </figure>
  )
}
