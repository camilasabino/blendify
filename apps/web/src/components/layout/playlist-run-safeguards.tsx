import { useIsMutating } from '@tanstack/react-query'
import { useBlocker } from 'react-router-dom'
import { GUEST_TRANSFER_MUTATION_KEY } from '@/components/playlist/generation-result-helpers'
import { ConfirmDialog } from '@/components/ui/dialog'
import { useGuestResultPersistence } from '@/hooks/use-guest-result-persistence'
import { useSpotifyPreviewLifecycle } from '@/hooks/use-spotify-preview-lifecycle'
import { useUnloadWarning } from '@/hooks/use-unload-warning'
import { useRoutePreflight } from '@/components/recovery/use-route-preflight'
import { useT } from '@/i18n/use-t'
import { areRoutesVerified } from '@/lib/runtime-recovery/route-preflight'
import { hasUnsavedWork } from '@/lib/runtime-recovery/unsaved-work'
import { isRunBusy, usePlaylistRunStore } from '@/stores/playlist-run-store'

export function PlaylistRunSafeguards() {
  const t = useT()
  const run = usePlaylistRunStore((state) => state.run)
  const { isResultUnsaved } = useGuestResultPersistence()
  useSpotifyPreviewLifecycle()
  const isPreparingTransfer =
    useIsMutating({ mutationKey: GUEST_TRANSFER_MUTATION_KEY }) > 0
  const isRunActive = run?.status.phase === 'active'
  const isGuestRunActive = isRunActive && run.spec.mode === 'guest'

  useUnloadWarning(isRunBusy(run) || isResultUnsaved || isPreparingTransfer)

  const blocker = useBlocker(
    ({ currentLocation, nextLocation, historyAction }) =>
      currentLocation.pathname !== nextLocation.pathname &&
      (isGuestRunActive ||
        (historyAction !== 'REPLACE' &&
          hasUnsavedWork() &&
          !areRoutesVerified())),
  )
  const isBlocked = blocker.state === 'blocked'
  const isUpdateUnreachable = useRoutePreflight(blocker, !isGuestRunActive)

  return (
    <>
      <ConfirmDialog
        open={isBlocked && isGuestRunActive}
        title={t('leaveGuard.title')}
        description={t('leaveGuard.body')}
        confirmLabel={t('leaveGuard.leave')}
        cancelLabel={t('leaveGuard.stay')}
        danger
        onConfirm={() => blocker.proceed?.()}
        onCancel={() => blocker.reset?.()}
      />
      <ConfirmDialog
        open={isBlocked && !isGuestRunActive && isUpdateUnreachable}
        title={t('recovery.unsaved.title')}
        description={t(
          navigator.onLine
            ? 'recovery.unsaved.updateBody'
            : 'recovery.unsaved.offlineBody',
        )}
        confirmLabel={t('recovery.unsaved.leave')}
        cancelLabel={t('leaveGuard.stay')}
        danger
        onConfirm={() => blocker.proceed?.()}
        onCancel={() => blocker.reset?.()}
      />
    </>
  )
}
