import { phaseMessageKey } from '@/components/playlist/generation-result-helpers'
import { generationFormCopy } from '@/components/playlist/generation-options'
import { PLAYLIST_RUN_COPY } from '@/components/playlist/playlist-run-copy'
import type { useT } from '@/i18n/use-t'
import type { MessageKey } from '@/i18n/messages'
import { outcomePlaylist } from '@/lib/playlist-generation'
import type {
  PlaylistRun,
  PlaylistRunFeature,
  SpotifySession,
} from '@/stores/playlist-run-store'

export type RunPresentation = {
  title: MessageKey
  action: MessageKey
  detail: string | null
  progress: boolean
  isFailure: boolean
}

function describeSpotifyRun(
  session: SpotifySession,
  copy: (typeof PLAYLIST_RUN_COPY)[PlaylistRunFeature],
  detail: string | null,
): RunPresentation {
  const { save } = session
  switch (save.phase) {
    case 'saving':
      return { title: copy.saving, action: 'runStatus.viewProgress', detail, progress: true, isFailure: false }
    case 'reconciling':
      return { title: copy.confirming, action: 'runStatus.viewProgress', detail, progress: true, isFailure: false }
    case 'settled':
      return save.destination.status === 'published'
        ? { title: copy.saved, action: 'runStatus.viewPlaylist', detail, progress: false, isFailure: false }
        : { title: copy.incomplete, action: 'runStatus.viewDetails', detail, progress: false, isFailure: true }
    case 'expired':
      return { title: copy.expired, action: 'runStatus.viewDetails', detail: null, progress: false, isFailure: true }
    case 'idle':
    case 'failed':
      return { title: copy.preview, action: 'runStatus.viewPreview', detail, progress: false, isFailure: false }
  }
}

export function describeRun(
  run: PlaylistRun,
  t: ReturnType<typeof useT>,
): RunPresentation {
  const copy = PLAYLIST_RUN_COPY[run.spec.feature]
  const { status } = run
  if (status.phase === 'active') {
    const { progress } = status
    const hint = generationFormCopy(run.spec.mode, run.spec.feature).workingHint
    return {
      title: copy.active,
      action: 'runStatus.viewProgress',
      detail: progress
        ? `${t(phaseMessageKey(progress.phase))} · ${progress.percent}%`
        : t(hint),
      progress: true,
      isFailure: false,
    }
  }
  if (status.phase === 'succeeded') {
    const detail =
      status.spotify?.title.trim() || outcomePlaylist(status.outcome)?.name || null
    if (status.spotify) {
      return describeSpotifyRun(status.spotify, copy, detail)
    }
    return {
      title: copy.succeeded,
      action: 'runStatus.viewPlaylist',
      detail,
      progress: false,
      isFailure: false,
    }
  }
  return {
    title: copy.failed,
    action: 'runStatus.viewDetails',
    detail: null,
    progress: false,
    isFailure: true,
  }
}
