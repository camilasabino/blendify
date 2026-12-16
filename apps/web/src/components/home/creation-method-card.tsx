import { ArrowRight } from 'lucide-react'
import { Link } from 'react-router-dom'
import {
  creationSurfaceClass,
  creationSurfaceHoverClass,
} from '@/components/creation/creation-surface'
import { CreationSymbol } from '@/components/creation/creation-symbol'
import { useT } from '@/i18n/use-t'
import type { CreationMethod } from '@/lib/creation-methods'
import { cn, focusRing } from '@/lib/utils'

const cardClass = cn(
  creationSurfaceClass,
  'relative flex h-full flex-col border border-transparent p-5 sm:p-6',
)

type CreationMethodCardProps = Readonly<{
  method: CreationMethod
  interactive: boolean
}>

export function CreationMethodCard({ method, interactive }: CreationMethodCardProps) {
  const t = useT()

  const content = (
    <>
      <span aria-hidden className="flex min-h-40 items-end justify-end pb-2 pr-10">
        <CreationSymbol id={method.id} className="h-28" />
      </span>
      <span className="block space-y-2 pt-6">
        <span className="flex items-center justify-between gap-3">
          <span className="type-title block text-ink">{t(method.labelKey)}</span>
          {interactive ? (
            <ArrowRight
              aria-hidden
              className="size-5 shrink-0 text-ink-muted transition-[color,translate] duration-150 group-hover:text-ink motion-safe:group-hover:translate-x-0.5 motion-reduce:transition-none"
            />
          ) : null}
        </span>
        <span className="block text-ink-secondary">{t(method.descriptionKey)}</span>
      </span>
    </>
  )

  if (!interactive) {
    return (
      <div className={cardClass}>
        {content}
      </div>
    )
  }

  return (
    <Link
      to={method.to}
      className={cn(cardClass, creationSurfaceHoverClass, focusRing)}
    >
      {content}
    </Link>
  )
}
