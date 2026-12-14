import type { ReactNode } from 'react'
import {
  supportedSelectionFilters,
  type PopularityMode,
  type SelectionFilters,
  type TrackOrderMode,
} from '@blendify/contracts'
import { GenreIcon } from '@/components/genres/genre-icon'
import { useGenreLabel } from '@/components/genres/genre-labels'
import {
  ORDER_OPTIONS,
  POPULARITY_OPTIONS,
  selectionFilterLabels,
} from '@/components/playlist/generation-options'
import { RecipePanel, RecipeSeeds } from '@/components/playlist/recipe-panel'
import type { StackSeed } from '@/components/playlist/seed-stack'
import type { Artist, Genre } from '@/lib/api'
import { useT } from '@/i18n/use-t'

export type MixRecipeSource =
  | Readonly<{ mode: 'artists'; artists: readonly Artist[] }>
  | Readonly<{ mode: 'genres'; genres: readonly Genre[] }>

export function MixRecipePanel({
  source,
  filters,
  popularity,
  orderMode,
  songs,
  tracksPerSource,
  budgetId,
  children,
}: Readonly<{
  source: MixRecipeSource
  filters: SelectionFilters
  popularity: PopularityMode
  orderMode: TrackOrderMode
  songs: number
  tracksPerSource: number
  budgetId: string
  children: ReactNode
}>) {
  const t = useT()
  const genreLabel = useGenreLabel()

  const isArtists = source.mode === 'artists'
  const seeds: StackSeed[] = isArtists
    ? source.artists.map((artist) => ({
        id: artist.id,
        name: artist.name,
        imageUrl: artist.imageUrl,
      }))
    : source.genres.map((genre) => ({
        id: genre.id,
        name: genreLabel(genre),
        icon: (
          <GenreIcon
            name={genre.name}
            id={genre.id}
            className="size-full bg-transparent"
            iconClassName="size-5"
          />
        ),
      }))
  const names = seeds.map((seed) => seed.name).join(', ')
  const filterLabels = selectionFilterLabels(
    supportedSelectionFilters(isArtists ? 'artist_mix' : 'genre_mix', filters),
    t,
  )
  const popularityOption = POPULARITY_OPTIONS.find(
    (option) => option.value === popularity,
  )
  const orderOption = ORDER_OPTIONS.find((option) => option.value === orderMode)
  let songsDetail: string | null = null
  if (seeds.length > 0) {
    if (tracksPerSource === 1) {
      songsDetail = t(isArtists ? 'create.perArtistOne' : 'create.perGenreOne')
    } else {
      songsDetail = t(isArtists ? 'create.perArtist' : 'create.perGenre', {
        songs: tracksPerSource,
      })
    }
  }

  return (
    <RecipePanel
      lead={
        <RecipeSeeds
          seeds={seeds}
          names={names}
          stackLabel={t(isArtists ? 'recipe.stackArtists' : 'recipe.stackGenres', {
            names,
          })}
          emptyHint={t(isArtists ? 'recipe.emptyArtists' : 'recipe.emptyGenres')}
        />
      }
      items={[
        {
          label: t('create.reach'),
          value: popularityOption ? t(popularityOption.labelKey) : null,
        },
        {
          label: t('create.order'),
          value: orderOption ? t(orderOption.labelKey) : null,
        },
        {
          label: t('recipe.filters'),
          value:
            filterLabels.length > 0
              ? filterLabels.join(' · ')
              : t('create.noFilters'),
        },
      ]}
      songs={songs}
      songsDetail={songsDetail}
      budgetId={budgetId}
    >
      {children}
    </RecipePanel>
  )
}
