import { Button } from '@/components/ui/button'
import { RemovableChip } from '@/components/ui/chip'
import { Spinner } from '@/components/ui/spinner'
import type { RecipeReusePhase } from '@/hooks/use-recipe-reuse'
import { useT } from '@/i18n/use-t'
import type { RecipeExclusionsDraft, UnavailableGenre } from '@/lib/recipe-reuse'

export function RecipeReuseBanner({ onLeave }: Readonly<{ onLeave: () => void }>) {
  const t = useT()
  return (
    <div className="mb-4 flex flex-wrap items-center justify-between gap-3 rounded-card border border-divider bg-card px-4 py-3">
      <p className="type-caption text-ink-secondary">{t('reuse.loaded')}</p>
      <Button type="button" variant="ghost" size="sm" onClick={onLeave}>
        {t('reuse.startFresh')}
      </Button>
    </div>
  )
}

export function RecipeReuseStatus({
  phase,
  onLeave,
  onRetry,
}: Readonly<{
  phase: Extract<RecipeReusePhase, 'loading' | 'unavailable' | 'error'>
  onLeave: () => void
  onRetry?: () => void
}>) {
  const t = useT()
  const message =
    phase === 'loading'
      ? t('reuse.loading')
      : phase === 'unavailable'
        ? t('reuse.unavailable')
        : t('reuse.error')
  const hint = phase === 'unavailable' ? t('reuse.unavailableHint') : null

  return (
    <div className="rounded-panel border border-divider bg-panel p-5 shadow-panel" role="status">
      <div className="flex items-center gap-3">
        {phase === 'loading' ? <Spinner /> : null}
        <p className="text-ink">{message}</p>
      </div>
      {hint ? <p className="type-caption mt-2 text-ink-secondary">{hint}</p> : null}
      {phase === 'loading' ? null : (
        <div className="mt-4 flex flex-wrap gap-2">
          {phase === 'error' && onRetry ? (
            <Button type="button" variant="secondary" size="sm" onClick={onRetry}>
              {t('reuse.retry')}
            </Button>
          ) : null}
          <Button type="button" variant="ghost" size="sm" onClick={onLeave}>
            {t('reuse.startFresh')}
          </Button>
        </div>
      )}
    </div>
  )
}

export function UnavailableGenreList({
  genres,
  onRemove,
}: Readonly<{
  genres: readonly UnavailableGenre[]
  onRemove: (id: string) => void
}>) {
  const t = useT()
  if (genres.length === 0) {
    return null
  }

  return (
    <div className="space-y-2">
      <p className="type-caption text-ink-muted">{t('reuse.genreUnavailable')}</p>
      <ul className="flex flex-wrap gap-2">
        {genres.map((genre) => (
          <RemovableChip
            key={genre.id}
            label={genre.name}
            onRemove={() => onRemove(genre.id)}
            removeLabel={t('reuse.removeExclusion', { name: genre.name })}
          />
        ))}
      </ul>
    </div>
  )
}

export function RecipeExclusionList({
  exclusions,
  onRemoveArtist,
  onRemoveTrack,
}: Readonly<{
  exclusions: RecipeExclusionsDraft
  onRemoveArtist: (name: string) => void
  onRemoveTrack: (title: string, artist: string | null) => void
}>) {
  const t = useT()
  if (exclusions.artists.length === 0 && exclusions.tracks.length === 0) {
    return null
  }

  return (
    <div className="space-y-2 border-t border-divider pt-6">
      <p className="type-label text-ink">{t('reuse.exclusions')}</p>
      <ul className="flex flex-wrap gap-2">
        {exclusions.artists.map((name) => (
          <RemovableChip
            key={`artist:${name}`}
            label={name}
            onRemove={() => onRemoveArtist(name)}
            removeLabel={t('reuse.removeExclusion', { name })}
          />
        ))}
        {exclusions.tracks.map((track) => {
          const label = track.artist ? `${track.title} · ${track.artist}` : track.title
          return (
            <RemovableChip
              key={`track:${track.title}:${track.artist ?? ''}`}
              label={label}
              onRemove={() => onRemoveTrack(track.title, track.artist)}
              removeLabel={t('reuse.removeExclusion', { name: label })}
            />
          )
        })}
      </ul>
    </div>
  )
}

export function RecipeDurationControl({
  minutes,
  note,
  onUseSongCount,
}: Readonly<{
  minutes: number | null
  note: string | null
  onUseSongCount: () => void
}>) {
  const t = useT()
  if (minutes === null && !note) {
    return null
  }

  return (
    <div className="space-y-2">
      {minutes !== null ? (
        <div className="flex flex-wrap items-center justify-between gap-3">
          <p className="type-caption text-ink-secondary">
            {t('reuse.durationActive', { minutes })}
          </p>
          <Button type="button" variant="ghost" size="sm" onClick={onUseSongCount}>
            {t('reuse.useSongCount')}
          </Button>
        </div>
      ) : null}
      {note ? (
        <p className="type-caption text-ink-secondary" role="status">
          {note}
        </p>
      ) : null}
    </div>
  )
}

export function RecipeOutcomeNotes({
  omittedNames,
  durationMinutes,
}: Readonly<{
  omittedNames: readonly string[]
  durationMinutes: number | null
}>) {
  const t = useT()
  if (omittedNames.length === 0 && durationMinutes === null) {
    return null
  }

  return (
    <div className="mb-4 space-y-2">
      {omittedNames.length > 0 ? (
        <p className="type-caption text-ink-secondary" role="status">
          {t('reuse.omittedSeeds', { names: omittedNames.join(', ') })}
        </p>
      ) : null}
      {durationMinutes !== null ? (
        <p className="type-caption text-ink-secondary">
          {t('reuse.durationResult', { minutes: durationMinutes })}
        </p>
      ) : null}
    </div>
  )
}
