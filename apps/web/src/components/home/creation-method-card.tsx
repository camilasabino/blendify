import { ArrowRight } from 'lucide-react'
import { Link } from 'react-router-dom'
import { CreationMethodArt } from '@/components/home/creation-method-art'
import { useT } from '@/i18n/use-t'
import {
  creationMethodLimit,
  type CreationMethod,
} from '@/lib/creation-methods'
import { cn, focusRing } from '@/lib/utils'

const cardClass =
  'group relative flex h-full flex-col rounded-panel border border-divider bg-panel p-5 shadow-panel transition-colors duration-150 sm:p-6'

type CreationMethodCardProps = Readonly<{
  method: CreationMethod
  interactive: boolean
}>

export function CreationMethodCard({ method, interactive }: CreationMethodCardProps) {
  const t = useT()
  const limit = creationMethodLimit(method.id, t)

  const content = (
    <>
      <span aria-hidden className="flex min-h-40 items-center">
        <span className="block w-full">
          <CreationMethodArt id={method.id} />
        </span>
      </span>
      <span className="block space-y-2 pt-6">
        <span className="flex items-center justify-between gap-3">
          <span className="type-title block text-ink">{t(method.labelKey)}</span>
          {interactive ? (
            <ArrowRight
              aria-hidden
              className="size-5 shrink-0 text-ink-muted transition-[color,translate] duration-150 group-hover:translate-x-0.5 group-hover:text-ink motion-reduce:transition-none"
            />
          ) : null}
        </span>
        <span className="block text-ink-secondary">{t(method.descriptionKey)}</span>
        {limit ? (
          <span className="type-caption block text-ink-muted">{limit}</span>
        ) : null}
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
      className={cn(cardClass, 'hover:border-line-strong hover:bg-raised', focusRing)}
    >
      {content}
    </Link>
  )
}
