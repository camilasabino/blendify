import { useId, type ReactNode } from 'react'
import { ChevronDown } from 'lucide-react'
import { cn, focusRing } from '@/lib/utils'

type FormSectionDisclosure = Readonly<{
  expanded: boolean
  onToggle: () => void
  summary: string
}>

type FormSectionProps = Readonly<{
  step?: number | string
  title: string
  description?: string
  children: ReactNode
  className?: string
  accent?: 'amber' | 'soft'
  disclosure?: FormSectionDisclosure
}>

export function FormSection({
  step,
  title,
  description,
  children,
  className,
  accent = 'soft',
  disclosure,
}: FormSectionProps) {
  const emphasized = accent === 'amber'
  const contentId = useId()
  const summaryId = useId()
  const collapsed = disclosure !== undefined && !disclosure.expanded

  return (
    <section
      className={cn(
        'rounded-panel border bg-panel p-5 shadow-panel sm:p-6',
        emphasized
          ? 'border-seed-line'
          : 'border-divider',
        collapsed &&
          'transition-colors hover:border-control-hover hover:bg-hover motion-reduce:transition-none',
        className,
      )}
    >
      <header
        className={cn(
          'relative flex items-start gap-3',
          !collapsed && 'mb-5 border-b border-divider pb-4',
        )}
      >
        {step != null ? (
          <span
            className={cn(
              'flex size-8 shrink-0 items-center justify-center rounded-full font-display text-sm font-semibold tabular-nums',
              emphasized
                ? 'bg-accent-soft text-accent-fg ring-1 ring-inset ring-accent-line'
                : 'bg-selected text-accent-fg',
            )}
          >
            {step}
          </span>
        ) : null}
        <div className="min-w-0 flex-1">
          <h2 className="font-display text-xl font-semibold tracking-[-0.01em] text-ink">
            {disclosure ? (
              <button
                type="button"
                aria-expanded={disclosure.expanded}
                aria-controls={contentId}
                aria-describedby={collapsed ? summaryId : undefined}
                onClick={disclosure.onToggle}
                className={cn(
                  'flex w-full cursor-pointer items-center justify-between gap-3 rounded-control text-left tracking-tight after:absolute after:inset-0 after:content-[""]',
                  focusRing,
                )}
              >
                <span>{title}</span>
                <ChevronDown
                  aria-hidden
                  className={cn(
                    'size-5 shrink-0 text-ink-secondary transition-transform motion-reduce:transition-none',
                    disclosure.expanded && 'rotate-180',
                  )}
                />
              </button>
            ) : (
              title
            )}
          </h2>
          {collapsed ? (
            <p
              id={summaryId}
              className="mt-1 text-sm leading-relaxed text-ink-secondary"
            >
              {disclosure.summary}
            </p>
          ) : null}
          {description ? (
            <p className="mt-1 text-sm leading-relaxed text-ink-secondary">
              {description}
            </p>
          ) : null}
        </div>
      </header>

      <div
        id={disclosure ? contentId : undefined}
        hidden={collapsed}
        className="space-y-4"
      >
        {collapsed ? null : children}
      </div>
    </section>
  )
}
