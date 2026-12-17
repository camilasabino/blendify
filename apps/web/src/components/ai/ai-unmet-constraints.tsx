import type { AiGenerationUnmetConstraint } from '@melofuse/contracts'
import { useT } from '@/i18n/use-t'
import { unmetConstraintView } from './ai-generation-copy'

export function AiUnmetConstraints({
  constraints,
  isPublished = false,
}: Readonly<{
  constraints: readonly AiGenerationUnmetConstraint[]
  isPublished?: boolean
}>) {
  const t = useT()

  if (constraints.length === 0) {
    return null
  }

  return (
    <section
      aria-labelledby="ai-unmet-title"
      className="space-y-2 border-t border-divider pt-4"
    >
      <h3 id="ai-unmet-title" className="text-sm font-medium text-ink">
        {t('ai.unmet.title')}
      </h3>
      <ul className="space-y-2 text-sm">
        {constraints.map((constraint) => {
          const view = unmetConstraintView(constraint, t, isPublished)
          return (
            <li key={view.key} className="break-words">
              <span className="font-medium text-ink-secondary">{view.label}: </span>
              <span className="text-ink-secondary">{view.message}</span>
            </li>
          )
        })}
      </ul>
    </section>
  )
}
