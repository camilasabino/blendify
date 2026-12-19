import { api } from '@/lib/api'
import type { StoredAiSession } from '@/lib/ai-session-storage'

/** Best effort: abandoning a session never fails because cancelling did. */
export async function cancelAiAttempt(
  session: StoredAiSession | null,
  options: { signal?: AbortSignal } = {},
): Promise<void> {
  if (!session?.attemptId) {
    return
  }
  try {
    await api.cancelAiAttempt(
      { sessionId: session.sessionId, accessKey: session.accessKey },
      session.attemptId,
      options,
    )
  } catch {
    return
  }
}
