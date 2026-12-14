import { useId, type ReactNode } from 'react'
import { ChevronDown } from 'lucide-react'
import { useT } from '@/i18n/use-t'
import { cn, focusRing } from '@/lib/utils'

export function AdvancedOptions({
  expanded,
  onToggle,
  summary,
  children,
}: Readonly<{
  expanded: boolean
  onToggle: () => void
  summary: string
  children: ReactNode
}>) {
  const t = useT()
  const contentId = useId()
  const summaryId = useId()

  return (
    <div className="border-t border-divider pt-5">
      <h2 className="type-heading text-ink">
        <button
          type="button"
          aria-expanded={expanded}
          aria-controls={contentId}
          aria-describedby={expanded ? undefined : summaryId}
          onClick={onToggle}
          className={cn(
            'flex w-full cursor-pointer items-center justify-between gap-3 rounded-control text-left',
            focusRing,
          )}
        >
          <span>{t('create.advanced')}</span>
          <ChevronDown
            aria-hidden
            className={cn(
              'size-5 shrink-0 text-ink-secondary transition-transform motion-reduce:transition-none',
              expanded && 'rotate-180',
            )}
          />
        </button>
      </h2>
      {expanded ? null : (
        <p id={summaryId} className="type-caption mt-1 text-ink-secondary">
          {summary}
        </p>
      )}
      <div id={contentId} hidden={!expanded} className="space-y-6 pt-5">
        {expanded ? children : null}
      </div>
    </div>
  )
}
