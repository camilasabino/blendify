import type { ReactNode } from 'react'
import { cn } from '@/lib/utils'

export type RecipeSummaryItem = Readonly<{
  label: string
  value: ReactNode
}>

type RecipeSummaryProps = Readonly<{
  items: readonly RecipeSummaryItem[]
  layout?: 'inline' | 'compact'
  className?: string
}>

export function RecipeSummary({ items, layout = 'inline', className }: RecipeSummaryProps) {
  const compact = layout === 'compact'

  return (
    <dl className={cn('grid gap-2.5', className)}>
      {items.map((item) => (
        <div
          key={item.label}
          className={cn(
            'grid min-w-0',
            compact
              ? 'gap-px border-t border-row-line pt-2.5 first:border-t-0 first:pt-0'
              : 'grid-cols-[6.5rem_minmax(0,1fr)] gap-3 text-control',
          )}
        >
          <dt className={cn('text-ink-secondary', compact && 'type-caption')}>{item.label}</dt>
          <dd className="m-0 min-w-0 text-pretty font-medium text-ink">{item.value}</dd>
        </div>
      ))}
    </dl>
  )
}
