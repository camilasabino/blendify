import { useId, useState, type ReactNode } from 'react'
import { Link } from 'react-router-dom'
import { Button } from '@/components/ui/button'
import { useTerms } from '@/hooks/use-terms'
import { useT } from '@/i18n/use-t'
import { ApiError } from '@/lib/api'
import { cn, focusRing } from '@/lib/utils'

const TERMS_VERSION_MISMATCH = 'TERMS_VERSION_MISMATCH'

const linkClass = cn(
  'rounded-control text-accent-fg underline underline-offset-4 transition-colors hover:text-amber-300',
  focusRing,
)

type TermsAgreementFormProps = Readonly<{
  acceptLabel: string
  onAccepted: () => void
  secondaryAction?: ReactNode
}>

export function TermsAgreementForm({
  acceptLabel,
  onAccepted,
  secondaryAction,
}: TermsAgreementFormProps) {
  const t = useT()
  const { accept } = useTerms()
  const checkboxId = useId()
  const [checked, setChecked] = useState(false)
  const [busy, setBusy] = useState(false)
  const [failed, setFailed] = useState<'save' | 'version' | null>(null)

  async function submit() {
    if (!checked || busy) {
      return
    }
    setBusy(true)
    setFailed(null)
    try {
      await accept()
      onAccepted()
    } catch (error) {
      setFailed(
        error instanceof ApiError && error.code === TERMS_VERSION_MISMATCH
          ? 'version'
          : 'save',
      )
    } finally {
      setBusy(false)
    }
  }

  return (
    <form
      className="space-y-4"
      onSubmit={(event) => {
        event.preventDefault()
        void submit()
      }}
    >
      <div className="flex items-start gap-3">
        <input
          id={checkboxId}
          type="checkbox"
          checked={checked}
          onChange={(event) => setChecked(event.target.checked)}
          className={cn('mt-0.5 size-5 shrink-0 cursor-pointer accent-amber-500', focusRing)}
        />
        <label
          htmlFor={checkboxId}
          className="cursor-pointer text-sm leading-relaxed text-cream-100"
        >
          {t('terms.checkbox')}
        </label>
      </div>
      <ul className="space-y-1 pl-8 text-sm">
        {(
          [
            ['/terms', 'terms.readTerms'],
            ['/privacy', 'terms.readPrivacy'],
          ] as const
        ).map(([to, label]) => (
          <li key={to}>
            <Link
              to={to}
              target="_blank"
              rel="noopener noreferrer"
              className={linkClass}
            >
              {t(label)}
              <span className="sr-only"> {t('common.opensNewTab')}</span>
            </Link>
          </li>
        ))}
      </ul>
      {failed ? (
        <p role="alert" className="text-sm leading-relaxed text-danger">
          {t(failed === 'version' ? 'terms.errorVersion' : 'terms.saveError')}
        </p>
      ) : null}
      <div className="flex flex-wrap justify-end gap-2">
        {secondaryAction}
        <Button type="submit" size="sm" disabled={!checked} loading={busy}>
          {busy ? t('terms.working') : acceptLabel}
        </Button>
      </div>
    </form>
  )
}
