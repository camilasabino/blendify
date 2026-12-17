import type { ReactNode } from 'react'
import {
  BackToCreateAction,
  ReloadAction,
} from '@/components/recovery/recovery-actions'
import { RecoveryScreen } from '@/components/recovery/recovery-screen'
import { RuntimeErrorBoundary } from '@/components/recovery/runtime-error-boundary'
import { useVersionReload } from '@/components/recovery/use-version-reload'
import { recoveryVariantOf } from '@/lib/runtime-recovery/recovery-variant'

export function RootRecovery({ error }: Readonly<{ error: unknown }>) {
  const variant = recoveryVariantOf(error, {
    runBusy: false,
    online: navigator.onLine,
    scope: 'root',
  })
  const reloading = useVersionReload(variant === 'update')
  return (
    <RecoveryScreen variant={variant} reloading={reloading}>
      <ReloadAction />
      <BackToCreateAction router={false} />
    </RecoveryScreen>
  )
}

export function RootErrorBoundary({ children }: Readonly<{ children: ReactNode }>) {
  return (
    <RuntimeErrorBoundary fallback={({ error }) => <RootRecovery error={error} />}>
      {children}
    </RuntimeErrorBoundary>
  )
}
