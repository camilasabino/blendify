import {
  readStoredAiSession,
  writeStoredAiHomeNotice,
  type AiHomeNotice,
  type AiHomeNoticeKind,
  type StoredAiSession,
} from '@/lib/ai-session-storage'

export type { AiHomeNotice, AiHomeNoticeKind }

type NoticeFlowPhase =
  | 'composing'
  | 'restoring'
  | 'interpreting'
  | 'clarifying'
  | 'reviewed'
  | 'generating'
  | 'generated'
  | 'generation_failed'

const PENDING_PHASES = new Set<NoticeFlowPhase>([
  'interpreting',
  'clarifying',
  'reviewed',
  'generating',
  'generation_failed',
  'restoring',
])

const PROGRESS_PHASES = new Set<NoticeFlowPhase>([
  'generating',
  'interpreting',
  'restoring',
])

export function aiHomeNoticeFromFlow(input: {
  phase: NoticeFlowPhase
  resultKey?: string | null
  hasPendingRefinement?: boolean
}): AiHomeNotice | null {
  const { phase, resultKey = null, hasPendingRefinement = false } = input

  if (phase === 'composing') {
    return null
  }

  if (PENDING_PHASES.has(phase) || hasPendingRefinement) {
    const kind: AiHomeNoticeKind = PROGRESS_PHASES.has(phase)
      ? 'progress'
      : 'continue'

    return {
      kind,
      noticeId: hasPendingRefinement
        ? `refinement:${resultKey ?? phase}`
        : `pending:${phase}`,
      seen: false,
    }
  }

  if (phase === 'generated') {
    return {
      kind: 'preview',
      noticeId: `preview:${resultKey ?? 'ready'}`,
      seen: false,
    }
  }

  return null
}

export function shouldShowAiHomeNotice(
  session: StoredAiSession | null,
): session is StoredAiSession {
  if (!session?.prompt.trim()) {
    return false
  }

  const notice = session.homeNotice
  if (!notice || notice.kind === 'progress' || notice.kind === 'continue') {
    return true
  }

  return !notice.seen
}

export function acknowledgeAiHomeNotice(
  sessionId: string,
  noticeId: string,
): void {
  const session = readStoredAiSession()
  if (!session || session.sessionId !== sessionId) {
    return
  }

  const current = session.homeNotice
  if (current?.noticeId === noticeId && current.seen) {
    return
  }

  writeStoredAiHomeNotice(sessionId, {
    kind: current?.noticeId === noticeId ? current.kind : 'preview',
    noticeId,
    seen: true,
  })
}

export function dismissAiHomeNotice(): StoredAiSession | null {
  const session = readStoredAiSession()
  if (!session) {
    return null
  }

  const notice = session.homeNotice
  writeStoredAiHomeNotice(
    session.sessionId,
    notice
      ? { ...notice, kind: 'preview', seen: true }
      : {
          kind: 'preview',
          noticeId: `dismissed:${session.sessionId}`,
          seen: true,
        },
  )

  return readStoredAiSession()
}

export function syncAiHomeNotice(
  session: StoredAiSession,
  notice: AiHomeNotice | null,
): StoredAiSession {
  if (!notice) {
    if (!session.homeNotice) {
      return session
    }
    writeStoredAiHomeNotice(session.sessionId, null)
    return { ...session, homeNotice: null }
  }

  const previous = session.homeNotice
  if (
    previous &&
    previous.noticeId === notice.noticeId &&
    previous.kind === notice.kind
  ) {
    return session
  }

  const preserveSeen =
    previous != null &&
    previous.noticeId === notice.noticeId &&
    notice.kind === 'preview'
  const nextNotice: AiHomeNotice = {
    ...notice,
    seen: preserveSeen ? previous.seen : notice.seen,
  }
  writeStoredAiHomeNotice(session.sessionId, nextNotice)
  return { ...session, homeNotice: nextNotice }
}

export function refreshAiHomeNotice(input: {
  phase: NoticeFlowPhase
  resultKey?: string | null
  hasPendingRefinement?: boolean
  acknowledgePreview?: boolean
}): void {
  const session = readStoredAiSession()
  if (!session) {
    return
  }

  const notice = aiHomeNoticeFromFlow({
    phase: input.phase,
    resultKey: input.resultKey,
    hasPendingRefinement: input.hasPendingRefinement,
  })
  const next = syncAiHomeNotice(session, notice)

  if (input.acknowledgePreview && notice?.kind === 'preview') {
    acknowledgeAiHomeNotice(next.sessionId, notice.noticeId)
  }
}
