import { Button } from '@/components/ui/button'
import { PageContainer } from '@/components/ui/page-container'
import { PageHeader } from '@/components/ui/page-header'
import { refreshSession } from '@/hooks/use-auth'
import { useDocumentTitle } from '@/hooks/use-document-title'
import { useT } from '@/i18n/use-t'
import { useAuthStore } from '@/stores/auth-store'

export function SessionUnreachable() {
  const t = useT()
  const isLoading = useAuthStore((state) => state.isLoading)
  useDocumentTitle(t('recovery.apiUnavailable.title'))

  return (
    <PageContainer width="form">
      <PageHeader
        title={t('recovery.apiUnavailable.title')}
        description={t('recovery.apiUnavailable.body')}
      />
      <Button
        loading={isLoading}
        onClick={() => void refreshSession({ retries: true })}
      >
        {t('common.retry')}
      </Button>
    </PageContainer>
  )
}
