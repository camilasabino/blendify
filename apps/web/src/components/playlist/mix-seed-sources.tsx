import { ChevronDown, Music2 } from 'lucide-react'
import { MAX_ARTISTS, MAX_GENRES } from '@blendify/contracts'
import type { Artist, Genre } from '@/lib/api'
import { ArtistChipList } from '@/components/artists/artist-chip-list'
import { ArtistSearch } from '@/components/artists/artist-search'
import { ArtistSimilarSuggestions } from '@/components/artists/artist-similar'
import { GenrePicker } from '@/components/genres/genre-picker'
import { Button } from '@/components/ui/button'
import { ClearAllButton } from '@/components/ui/chip'
import { FieldError } from '@/components/ui/feedback'
import { Label } from '@/components/ui/label'
import { Textarea } from '@/components/ui/textarea'
import type { useT } from '@/i18n/use-t'
import { cn, focusRing } from '@/lib/utils'

export function SelectionHeader({
  labelFor,
  label,
  count,
  max,
  clearLabel,
  onClear,
}: Readonly<{
  labelFor?: string
  label: string
  count: number
  max: number
  clearLabel: string
  onClear: () => void
}>) {
  return (
    <div className="flex min-h-8 items-center gap-2">
      {labelFor ? (
        <Label htmlFor={labelFor}>{label}</Label>
      ) : (
        <span className="type-label text-ink">{label}</span>
      )}
      <span className="type-caption rounded-full bg-selected px-2 py-0.5 tabular-nums text-ink-secondary">
        {count}/{max}
      </span>
      {count > 0 ? (
        <span className="ml-auto">
          <ClearAllButton onClick={onClear}>{clearLabel}</ClearAllButton>
        </span>
      ) : null}
    </div>
  )
}

export function MixArtistSource({
  artists,
  artistSearchId,
  seedErrorId,
  selectedIds,
  onAddArtist,
  onRemoveArtist,
  onClearArtists,
  pasteOpen,
  onTogglePaste,
  pasteId,
  pasteRegionId,
  pasteHintId,
  pasteErrorId,
  pasteList,
  onPasteChange,
  onResolve,
  resolvePending,
  resolveError,
  suggestionsEnabled,
  t,
}: Readonly<{
  artists: Artist[]
  artistSearchId: string
  seedErrorId?: string
  selectedIds: Set<string>
  onAddArtist: (artist: Artist) => void
  onRemoveArtist: (id: string) => void
  onClearArtists: () => void
  pasteOpen: boolean
  onTogglePaste: () => void
  pasteId: string
  pasteRegionId: string
  pasteHintId: string
  pasteErrorId: string
  pasteList: string
  onPasteChange: (value: string) => void
  onResolve: () => void
  resolvePending: boolean
  resolveError: string | null
  suggestionsEnabled: boolean
  t: ReturnType<typeof useT>
}>) {
  return (
    <div className="space-y-3">
      <SelectionHeader
        labelFor={artistSearchId}
        label={t('create.artists')}
        count={artists.length}
        max={MAX_ARTISTS}
        clearLabel={t('create.clearAll')}
        onClear={onClearArtists}
      />
      <ArtistSearch
        inputId={artistSearchId}
        errorId={seedErrorId}
        selectedIds={selectedIds}
        onSelect={onAddArtist}
        disabled={artists.length >= MAX_ARTISTS}
      />
      {artists.length === 0 ? (
        <p className="text-ink-muted">
          {t('create.artistsEmpty', { max: MAX_ARTISTS })}
        </p>
      ) : (
        <ArtistChipList artists={artists} onRemove={onRemoveArtist} />
      )}
      <ArtistSimilarSuggestions
        selected={artists}
        max={MAX_ARTISTS}
        enabled={suggestionsEnabled}
        onSelect={onAddArtist}
      />

      <div>
        <button
          type="button"
          aria-expanded={pasteOpen}
          aria-controls={pasteRegionId}
          onClick={onTogglePaste}
          className={cn(
            'inline-flex min-h-9 items-center gap-2 rounded-control text-sm font-medium text-ink-secondary transition-colors hover:text-ink',
            focusRing,
          )}
        >
          <ChevronDown
            aria-hidden
            className={cn(
              'size-4 text-ink-muted transition-transform motion-reduce:transition-none',
              pasteOpen && 'rotate-180',
            )}
          />
          {t('create.paste')}
        </button>
        <div id={pasteRegionId} hidden={!pasteOpen} className="space-y-2 pt-2">
          <Label htmlFor={pasteId} className="sr-only">
            {t('create.paste')}
          </Label>
          <Textarea
            id={pasteId}
            placeholder={t('create.pastePlaceholder')}
            value={pasteList}
            onChange={(e) => onPasteChange(e.target.value)}
            aria-invalid={resolveError ? true : undefined}
            aria-describedby={
              resolveError ? `${pasteErrorId} ${pasteHintId}` : pasteHintId
            }
            rows={4}
          />
          <p id={pasteHintId} className="type-caption text-ink-muted">
            {t('create.pasteHint')}
          </p>
          <div className="flex flex-wrap items-center gap-3">
            <Button
              type="button"
              variant="secondary"
              onClick={onResolve}
              loading={resolvePending}
              disabled={!pasteList.trim()}
            >
              {!resolvePending ? <Music2 aria-hidden className="size-4" /> : null}
              {t('create.resolve')}
            </Button>
            <FieldError id={pasteErrorId} role="alert">
              {resolveError}
            </FieldError>
          </div>
        </div>
      </div>
    </div>
  )
}

export function MixGenreSource({
  genres,
  seedErrorId,
  onToggleGenre,
  onRemoveGenre,
  onClearGenres,
  t,
}: Readonly<{
  genres: Genre[]
  seedErrorId?: string
  onToggleGenre: (genre: Genre) => void
  onRemoveGenre: (id: string) => void
  onClearGenres: () => void
  t: ReturnType<typeof useT>
}>) {
  return (
    <div className="space-y-3">
      <SelectionHeader
        label={t('create.genres')}
        count={genres.length}
        max={MAX_GENRES}
        clearLabel={t('create.clearAll')}
        onClear={onClearGenres}
      />
      <GenrePicker
        selected={genres}
        max={MAX_GENRES}
        onToggle={onToggleGenre}
        onRemove={onRemoveGenre}
        errorId={seedErrorId}
      />
    </div>
  )
}
