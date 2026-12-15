import { useState } from 'react'
import { Link } from 'react-router-dom'
import { X } from 'lucide-react'
import { GenerationProgressBar } from '@/components/playlist/generation-result-panel'
import { PLAYLIST_RUN_COPY } from '@/components/playlist/playlist-run-copy'
import { describeRun } from '@/components/playlist/playlist-run-presentation'
import { buttonVariants } from '@/components/ui/button'
import { useT } from '@/i18n/use-t'
import { isAiCreationEnabled } from '@/lib/ai-creation'
import {
  dismissAiHomeNotice,
  shouldShowAiHomeNotice,
} from '@/lib/ai-home-notice'
import {
  readStoredAiSession,
  type StoredAiSession,
} from '@/lib/ai-session-storage'
import { AI_PATH } from '@/lib/app-routes'
import { cn, focusRing } from '@/lib/utils'
import {
  isRunBusy,
  usePlaylistRunStore,
  type PlaylistRun,
} from '@/stores/playlist-run-store'

const resumeCardClass =
  'space-y-3 rounded-panel border border-seed-line bg-panel p-4 shadow-panel sm:p-5'

function DismissNoticeButton({
  onDismiss,
}: Readonly<{ onDismiss: () => void }>) {
  const t = useT()

  return (
    <button
      type="button"
      aria-label={t('runStatus.dismiss')}
      onClick={onDismiss}
      className={cn(
        'inline-flex size-9 items-center justify-center rounded-full text-ink-secondary transition-colors hover:bg-hover hover:text-ink',
        focusRing,
      )}
    >
      <X aria-hidden className="size-4.5" />
    </button>
  )
}

function RunResumeCard({ run }: Readonly<{ run: PlaylistRun }>) {
  const t = useT()
  const { title, action, detail, progress } = describeRun(run, t)
  const busy = isRunBusy(run)
  const activeProgress =
    run.status.phase === 'active' ? run.status.progress : null

  return (
    <section aria-label={t('runStatus.label')} className={resumeCardClass}>
      <div className="flex items-start justify-between gap-3">
        <div className="min-w-0 space-y-1">
          <h2 className="type-heading text-ink">{t(title)}</h2>
          {detail ? (
            <p className="break-words type-control font-normal text-ink-secondary">
              {detail}
            </p>
          ) : null}
        </div>
        <div className="flex shrink-0 items-center gap-1">
          <Link
            to={PLAYLIST_RUN_COPY[run.spec.feature].originPath}
            className={buttonVariants({ variant: 'secondary', size: 'sm' })}
          >
            {t(action)}
          </Link>
          {busy ? null : (
            <DismissNoticeButton
              onDismiss={() => usePlaylistRunStore.getState().markSeen(run.id)}
            />
          )}
        </div>
      </div>
      {progress ? (
        <GenerationProgressBar
          progress={activeProgress}
          progressLabel={t(title)}
        />
      ) : null}
    </section>
  )
}

function AiResumeCard({
  prompt,
  dismissible,
  onDismiss,
}: Readonly<{
  prompt: string
  dismissible: boolean
  onDismiss: () => void
}>) {
  const t = useT()

  return (
    <section aria-label={t('home.resumeAi')} className={resumeCardClass}>
      <div className="flex items-start justify-between gap-3">
        <div className="min-w-0 space-y-1">
          <h2 className="type-heading text-ink">{t('home.resumeAi')}</h2>
          <p className="line-clamp-2 break-words type-control font-normal text-ink-secondary">
            {prompt}
          </p>
        </div>
        <div className="flex shrink-0 items-center gap-1">
          <Link
            to={AI_PATH}
            className={cn(
              buttonVariants({ variant: 'secondary', size: 'sm' }),
              'shrink-0',
            )}
          >
            {t('home.resumeAiAction')}
          </Link>
          {dismissible ? <DismissNoticeButton onDismiss={onDismiss} /> : null}
        </div>
      </div>
    </section>
  )
}

export function ResumeCreation() {
  const run = usePlaylistRunStore((state) => state.run)
  const [aiSession, setAiSession] = useState<StoredAiSession | null>(() =>
    isAiCreationEnabled() ? readStoredAiSession() : null,
  )
  const resumableRun = run && (isRunBusy(run) || !run.seen) ? run : null
  const showAiNotice = shouldShowAiHomeNotice(aiSession)
  const aiPrompt = showAiNotice ? aiSession.prompt.trim() : null
  const aiDismissible =
    !aiSession?.homeNotice || aiSession.homeNotice.kind === 'preview'

  if (!resumableRun && !aiPrompt) {
    return null
  }

  return (
    <div className="space-y-3">
      {resumableRun ? <RunResumeCard run={resumableRun} /> : null}
      {aiPrompt ? (
        <AiResumeCard
          prompt={aiPrompt}
          dismissible={aiDismissible}
          onDismiss={() => setAiSession(dismissAiHomeNotice())}
        />
      ) : null}
    </div>
  )
}
