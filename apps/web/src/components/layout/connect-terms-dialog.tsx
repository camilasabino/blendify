import { useLocation } from 'react-router-dom'
import { TermsAgreementForm } from '@/components/layout/terms-agreement-form'
import { Button } from '@/components/ui/button'
import { Dialog } from '@/components/ui/dialog'
import { useAuth } from '@/hooks/use-auth'
import { useTerms } from '@/hooks/use-terms'
import { useT } from '@/i18n/use-t'
import { markAppReturnTarget } from '@/lib/app-return-target'
import { cn, focusRing } from '@/lib/utils'
import { useTermsPromptStore } from '@/stores/terms-prompt-store'

export function ConnectTermsDialog() {
  const t = useT()
  const open = useTermsPromptStore((s) => s.open)
  const hide = useTermsPromptStore((s) => s.hide)
  const { version } = useTerms()
  const { login } = useAuth()
  const { pathname } = useLocation()

  if (!open) {
    return null
  }

  return (
    <Dialog open onClose={hide} title={t('terms.connectTitle')}>
      <p className="mb-4 text-sm leading-relaxed text-cream-300">
        {t('terms.connectIntro', { version })}
      </p>
      <TermsAgreementForm
        acceptLabel={t('terms.acceptConnect')}
        onAccepted={() => {
          hide()
          markAppReturnTarget(pathname)
          login()
        }}
        secondaryAction={
          <Button type="button" size="sm" variant="ghost" onClick={hide}>
            {t('terms.notNow')}
          </Button>
        }
      />
      <button
        type="button"
        onClick={() => {
          hide()
          login()
        }}
        className={cn(
          'mt-4 rounded-control text-left text-sm text-cream-400 underline underline-offset-4 transition-colors hover:text-accent-fg',
          focusRing,
        )}
      >
        {t('terms.signInExisting')}
      </button>
    </Dialog>
  )
}
