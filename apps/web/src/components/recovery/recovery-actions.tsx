import type { ReactNode } from 'react'
import { Link } from 'react-router-dom'
import { Button, buttonVariants } from '@/components/ui/button'
import { useT } from '@/i18n/use-t'
import { APP_HOME_PATH } from '@/lib/app-routes'
import { reloadPage } from '@/lib/runtime-recovery/reload-page'
import { cn } from '@/lib/utils'

type ActionProps = Readonly<{ primary?: boolean }>

export function ReloadAction({ primary = true }: ActionProps) {
  const t = useT()
  return (
    <Button variant={primary ? 'default' : 'outline'} onClick={reloadPage}>
      {t('recovery.reload')}
    </Button>
  )
}

export function RetryAction({
  onRetry,
}: Readonly<{ onRetry: () => void }>) {
  const t = useT()
  return <Button onClick={onRetry}>{t('common.retry')}</Button>
}

export function GoBackAction({ onGoBack }: Readonly<{ onGoBack: () => void }>) {
  const t = useT()
  return <Button onClick={onGoBack}>{t('recovery.goBack')}</Button>
}

export function BackToCreateAction({
  router,
}: Readonly<{ router: boolean }>) {
  const t = useT()
  const className = cn(buttonVariants({ variant: 'outline' }))
  const label: ReactNode = t('recovery.backToCreate')
  return router ? (
    <Link to={APP_HOME_PATH} className={className}>
      {label}
    </Link>
  ) : (
    <a href={APP_HOME_PATH} className={className}>
      {label}
    </a>
  )
}
