import type { ReactNode } from 'react'
import {
  supportedSelectionFilters,
  type PlaylistKind,
  type PopularityMode,
  type SelectionFilters,
  type TrackOrderMode,
} from '@blendify/contracts'
import { TrackTitle } from '@/components/brand/explicit-badge'
import { SeedArtwork } from '@/components/playlist/discover-seed-field'
import {
  ORDER_OPTIONS,
  POPULARITY_OPTIONS,
  selectionFilterLabels,
} from '@/components/playlist/generation-options'
import { RecipePanel } from '@/components/playlist/recipe-panel'
import { useT } from '@/i18n/use-t'

export type DiscoverRecipeSeed = Readonly<{
  kind: 'artist' | 'track'
  name: string
  imageUrl?: string | null
  credit?: string
  explicit?: boolean
}>

export function DiscoverRecipePanel({
  seed,
  kind,
  filters,
  popularity,
  orderMode,
  songs,
  budgetId,
  children,
}: Readonly<{
  seed: DiscoverRecipeSeed | null
  kind: PlaylistKind
  filters: SelectionFilters
  popularity: PopularityMode
  orderMode: TrackOrderMode
  songs: number
  budgetId: string
  children: ReactNode
}>) {
  const t = useT()
  const filterLabels = selectionFilterLabels(
    supportedSelectionFilters(kind, filters),
    t,
  )
  const popularityOption = POPULARITY_OPTIONS.find(
    (option) => option.value === popularity,
  )
  const orderOption = ORDER_OPTIONS.find((option) => option.value === orderMode)

  return (
    <RecipePanel
      lead={
        seed ? (
          <div className="flex min-w-0 items-center gap-3">
            <SeedArtwork
              imageUrl={seed.imageUrl}
              title={seed.name}
              rounded={seed.kind === 'artist'}
              className="size-12"
              initialClassName="text-lg"
            />
            <div className="min-w-0">
              <TrackTitle
                name={seed.name}
                explicit={seed.explicit}
                className="font-semibold text-ink"
              />
              {seed.credit ? (
                <p
                  className="type-caption truncate text-ink-secondary"
                  title={seed.credit}
                >
                  {seed.credit}
                </p>
              ) : null}
            </div>
          </div>
        ) : (
          <p className="text-ink-muted">{t('recipe.emptySeed')}</p>
        )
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
      songsDetail={seed ? t('discover.summarySeed', { seed: seed.name }) : null}
      budgetId={budgetId}
    >
      {children}
    </RecipePanel>
  )
}
