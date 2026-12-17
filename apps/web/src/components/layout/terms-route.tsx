import { Outlet } from 'react-router-dom'
import { RouteSpinner } from '@/components/layout/route-spinner'
import { SessionUnreachable } from '@/components/layout/session-unreachable'
import { TermsAgreementForm } from '@/components/layout/terms-agreement-form'
import { PageContainer } from '@/components/ui/page-container'
import { PageHeader } from '@/components/ui/page-header'
import { useCapabilities } from '@/hooks/use-capabilities'
import { useDocumentTitle } from '@/hooks/use-document-title'
import { useTerms } from '@/hooks/use-terms'
import { useT } from '@/i18n/use-t'
import { useAuthStore } from '@/stores/auth-store'

export function TermsRoute() {
  const { isResolved, canGenerate } = useCapabilities()
  const { accepted } = useTerms()
  const sessionUnreachable = useAuthStore((state) => state.sessionUnreachable)

  if (!isResolved) {
    return <RouteSpinner />
  }

  if (sessionUnreachable) {
    return <SessionUnreachable />
  }

  return canGenerate && !accepted ? <TermsGate /> : <Outlet />
}

function TermsGate() {
  const t = useT()
  const { version } = useTerms()
  useDocumentTitle(t('terms.gateTitle'))

  return (
    <PageContainer width="form">
      <PageHeader
        title={t('terms.gateTitle')}
        description={t('terms.gateIntro', { version })}
      />
      <TermsAgreementForm
        acceptLabel={t('terms.accept')}
        onAccepted={() => undefined}
      />
      <p className="text-sm leading-relaxed text-ink-muted">
        {t('terms.declineNote')}
      </p>
    </PageContainer>
  )
}
