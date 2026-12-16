import {
  creationSurfaceClass,
  creationSurfaceHoverClass,
} from '@/components/creation/creation-surface'
import { CreationSymbol } from '@/components/creation/creation-symbol'
import { useT } from '@/i18n/use-t'
import type { CreationMethod } from '@/lib/creation-methods'
import { cn } from '@/lib/utils'

export function CreationMethodTile({ method }: Readonly<{ method: CreationMethod }>) {
  const t = useT()

  return (
    <li
      className={cn(
        creationSurfaceClass,
        creationSurfaceHoverClass,
        'flex min-w-0 flex-col overflow-hidden p-5',
      )}
    >
      <div aria-hidden className="flex justify-end pb-4 pr-9 pt-8 lg:pr-11 lg:pt-9">
        <CreationSymbol id={method.id} className="h-24 lg:h-28" />
      </div>
      <div className="relative mt-auto space-y-1.5">
        <h3 className="type-title text-ink">{t(method.labelKey)}</h3>
        <p className="max-w-[40ch] text-ink-secondary md:min-h-[4.65em] lg:min-h-[3.1em]">
          {t(method.descriptionKey)}
        </p>
      </div>
    </li>
  )
}
