import type { ReactNode } from 'react'
import { useLocation, useNavigate, useRouteError } from 'react-router-dom'
import {
  BackToCreateAction,
  GoBackAction,
  ReloadAction,
  RetryAction,
} from '@/components/recovery/recovery-actions'
import { RecoveryScreen } from '@/components/recovery/recovery-screen'
import {
  RuntimeErrorBoundary,
  type BoundaryFailure,
} from '@/components/recovery/runtime-error-boundary'
import { APP_HOME_PATH } from '@/lib/app-routes'
import { useVersionReload } from '@/components/recovery/use-version-reload'
import { recoveryVariantOf } from '@/lib/runtime-recovery/recovery-variant'
import { isRunBusy, usePlaylistRunStore } from '@/stores/playlist-run-store'

const RETRIES_BEFORE_RELOAD = 1

type RouteRecoveryProps = Readonly<{
  error: unknown
  failures?: number
  reset?: () => void
}>

export function RouteRecovery({
  error,
  failures = 1,
  reset,
}: RouteRecoveryProps) {
  const { pathname } = useLocation()
  const navigate = useNavigate()
  const runBusy = isRunBusy(usePlaylistRunStore((state) => state.run))
  const variant = recoveryVariantOf(error, {
    runBusy,
    online: navigator.onLine,
    scope: 'route',
  })
  const reloading = useVersionReload(variant === 'update')
  const showBackToCreate = pathname !== APP_HOME_PATH

  let actions: ReactNode
  if (variant === 'updateBusy') {
    actions = (
      <>
        <GoBackAction onGoBack={() => void navigate(-1)} />
        <ReloadAction primary={false} />
      </>
    )
  } else if (variant === 'unexpected' && reset && failures <= RETRIES_BEFORE_RELOAD) {
    actions = (
      <>
        <RetryAction onRetry={reset} />
        {showBackToCreate ? <BackToCreateAction router /> : null}
      </>
    )
  } else {
    actions = (
      <>
        <ReloadAction />
        {showBackToCreate ? <BackToCreateAction router /> : null}
      </>
    )
  }

  return (
    <RecoveryScreen
      variant={variant}
      reloading={reloading}
      withLanguageSwitcher
    >
      {actions}
    </RecoveryScreen>
  )
}

export function RouteErrorBoundary({ children }: Readonly<{ children: ReactNode }>) {
  const { pathname } = useLocation()
  return (
    <RuntimeErrorBoundary
      resetKeys={[pathname]}
      fallback={({ error, failures, reset }: BoundaryFailure) => (
        <RouteRecovery error={error} failures={failures} reset={reset} />
      )}
    >
      {children}
    </RuntimeErrorBoundary>
  )
}

export function RouterErrorFallback() {
  const error = useRouteError()
  return <RouteRecovery error={error} />
}
