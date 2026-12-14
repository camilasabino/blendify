import type { RefObject } from 'react'
import { Button } from '@/components/ui/button'
import { useT } from '@/i18n/use-t'

type AiCurrentRequestProps = Readonly<{
  prompt: string
  onEdit: () => void
  editButtonRef?: RefObject<HTMLButtonElement | null>
}>

export function AiCurrentRequest({ prompt, onEdit, editButtonRef }: AiCurrentRequestProps) {
  const t = useT()

  return (
    <section aria-labelledby="ai-current-request-title" className="space-y-3">
      <div className="flex flex-wrap items-start justify-between gap-3">
        <h2 id="ai-current-request-title" className="type-heading text-ink">
          {t('ai.requestTitle')}
        </h2>
        <Button ref={editButtonRef} variant="secondary" size="sm" onClick={onEdit}>
          {t('ai.editRequest')}
        </Button>
      </div>
      <p className="text-pretty text-base leading-relaxed text-ink">“{prompt}”</p>
    </section>
  )
}
