import type { ReactNode } from 'react'
import { useId } from 'react'
import {
  RecipeSummary,
  type RecipeSummaryItem,
} from '@/components/playlist/recipe-summary'
import { SeedStack, type StackSeed } from '@/components/playlist/seed-stack'
import { useT } from '@/i18n/use-t'
import { PLAYLIST_TRACK_CAP } from '@/lib/utils'

export function RecipeSeeds({
  seeds,
  stackLabel,
  names,
  namesContent,
  emptyHint,
  ringClassName = 'ring-panel',
}: Readonly<{
  seeds: readonly StackSeed[]
  stackLabel: string
  names: string
  namesContent?: ReactNode
  emptyHint: string
  ringClassName?: string
}>) {
  if (seeds.length === 0) {
    return <p className="text-ink-muted">{emptyHint}</p>
  }

  return (
    <div className="flex min-w-0 items-center gap-3">
      <SeedStack
        seeds={seeds}
        label={stackLabel}
        size={40}
        max={4}
        ringClassName={ringClassName}
      />
      {namesContent ? (
        <p className="min-w-0 break-words font-semibold text-ink">
          {namesContent}
        </p>
      ) : (
        <p className="min-w-0 line-clamp-2 font-semibold text-ink" title={names}>
          {names}
        </p>
      )}
    </div>
  )
}

export function RecipePanel({
  lead,
  items,
  songs,
  songsDetail,
  budgetId,
  children,
}: Readonly<{
  lead: ReactNode
  items: readonly RecipeSummaryItem[]
  songs: number
  songsDetail: string | null
  budgetId: string
  children: ReactNode
}>) {
  const t = useT()
  const titleId = useId()

  return (
    <section
      aria-labelledby={titleId}
      className="space-y-5 rounded-panel border border-divider bg-panel p-5 shadow-panel sm:p-6"
    >
      <h2 id={titleId} className="type-heading text-ink">
        {t('recipe.title')}
      </h2>
      {lead}
      <RecipeSummary
        items={items}
        layout="compact"
        className="max-lg:grid-cols-2 max-lg:gap-x-4 max-lg:[&>div]:border-t-0 max-lg:[&>div]:pt-0 max-lg:[&>div:last-child]:col-span-2"
      />
      <div
        id={budgetId}
        className="border-t border-divider pt-4"
      >
        <p className="flex items-baseline gap-2">
          <span className="font-display text-[1.75rem] font-semibold leading-none tabular-nums text-ink">
            {t('recipe.budgetValue', { count: songs })}
          </span>
          <span className="text-ink-secondary tabular-nums">
            {t('recipe.budgetCap', { cap: PLAYLIST_TRACK_CAP })}
          </span>
        </p>
        {songsDetail ? (
          <p className="type-caption mt-1.5 text-ink-muted tabular-nums">
            {songsDetail}
          </p>
        ) : null}
      </div>
      {children}
    </section>
  )
}
