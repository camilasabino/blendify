import { Outlet } from 'react-router-dom'
import { RouteSpinner } from '@/components/layout/route-spinner'
import { TermsAgreementForm } from '@/components/layout/terms-agreement-form'
import { PageContainer } from '@/components/ui/page-container'
import { PageHeader } from '@/components/ui/page-header'
import { useCapabilities } from '@/hooks/use-capabilities'
import { useDocumentTitle } from '@/hooks/use-document-title'
import { useTerms } from '@/hooks/use-terms'
import { useT } from '@/i18n/use-t'

export function TermsRoute() {
  const { isResolved, canGenerate } = useCapabilities()
  const { accepted } = useTerms()

  if (!isResolved) {
    return <RouteSpinner />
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
        eyebrow={t('terms.gateEyebrow')}
        title={t('terms.gateTitle')}
        description={t('terms.gateIntro', { version })}
      />
      <TermsAgreementForm
        acceptLabel={t('terms.accept')}
        onAccepted={() => undefined}
      />
      <p className="text-sm leading-relaxed text-cream-400">
        {t('terms.declineNote')}
      </p>
    </PageContainer>
  )
}
