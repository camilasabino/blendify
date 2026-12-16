import {
  acknowledgeAiHomeNotice,
  aiHomeNoticeFromFlow,
  dismissAiHomeNotice,
  shouldShowAiHomeNotice,
  syncAiHomeNotice,
} from '@/lib/ai-home-notice'
import {
  clearStoredAiSession,
  readStoredAiSession,
  writeStoredAiSession,
} from '@/lib/ai-session-storage'

const session = {
  sessionId: 'session-1',
  accessKey: 'access-1',
  prompt: 'Upbeat songs for a long run',
  playlistTitle: null,
  removedPositions: [],
  curatedResult: null,
}

describe('ai home notice', () => {
  beforeEach(() => {
    clearStoredAiSession()
  })

  it('keeps showing progress and continue notices until the work is finished', () => {
    expect(aiHomeNoticeFromFlow({ phase: 'generating' })).toEqual({
      kind: 'progress',
      noticeId: 'pending:generating',
      seen: false,
    })
    expect(aiHomeNoticeFromFlow({ phase: 'clarifying' })).toEqual({
      kind: 'continue',
      noticeId: 'pending:clarifying',
      seen: false,
    })
    expect(
      shouldShowAiHomeNotice({
        ...session,
        homeNotice: {
          kind: 'continue',
          noticeId: 'pending:clarifying',
          seen: false,
        },
      }),
    ).toBe(true)
  })

  it('hides a preview notice after it has been acknowledged without clearing the session', () => {
    writeStoredAiSession({
      ...session,
      homeNotice: { kind: 'preview', noticeId: 'preview:ready', seen: false },
    })

    acknowledgeAiHomeNotice(session.sessionId, 'preview:ready')

    const stored = readStoredAiSession()
    expect(stored?.homeNotice).toEqual({
      kind: 'preview',
      noticeId: 'preview:ready',
      seen: true,
    })
    expect(stored?.prompt).toBe(session.prompt)
    expect(shouldShowAiHomeNotice(stored)).toBe(false)
  })

  it('lets Create Home dismiss a preview notice without dropping the draft', () => {
    writeStoredAiSession({
      ...session,
      homeNotice: { kind: 'preview', noticeId: 'preview:ready', seen: false },
    })

    const next = dismissAiHomeNotice()

    expect(next?.sessionId).toBe(session.sessionId)
    expect(next?.prompt).toBe(session.prompt)
    expect(shouldShowAiHomeNotice(next)).toBe(false)
  })

  it('reopens the notice when a newer preview key arrives', () => {
    const previous = syncAiHomeNotice(session, {
      kind: 'preview',
      noticeId: 'preview:v1',
      seen: true,
    })
    expect(shouldShowAiHomeNotice(previous)).toBe(false)

    const next = syncAiHomeNotice(previous, {
      kind: 'preview',
      noticeId: 'preview:v2',
      seen: false,
    })

    expect(next.homeNotice).toEqual({
      kind: 'preview',
      noticeId: 'preview:v2',
      seen: false,
    })
    expect(shouldShowAiHomeNotice(next)).toBe(true)
  })

  it('treats a pending refinement as a continue notice', () => {
    expect(
      aiHomeNoticeFromFlow({
        phase: 'generated',
        resultKey: 'Night run:12:ref-1:none',
        hasPendingRefinement: true,
      }),
    ).toEqual({
      kind: 'continue',
      noticeId: 'refinement:Night run:12:ref-1:none',
      seen: false,
    })
  })
})
