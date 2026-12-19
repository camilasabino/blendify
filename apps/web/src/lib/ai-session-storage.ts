import { MAX_TRACKS } from '@melofuse/contracts'
import { z } from 'zod'

const STORAGE_KEY = 'melofuse.aiSession'
const HOME_NOTICE_STORAGE_KEY = 'melofuse.aiHomeNotice'

export type AiHomeNoticeKind = 'progress' | 'continue' | 'preview'

export type AiHomeNotice = Readonly<{
  kind: AiHomeNoticeKind
  noticeId: string
  seen: boolean
}>

export type StoredAiSession = Readonly<{
  sessionId: string
  accessKey: string
  prompt: string
  playlistTitle: string | null
  removedPositions: readonly number[]
  curatedResult: string | null
  /** The generation or refinement that may still be running on the server. */
  attemptId?: string | null
  homeNotice?: AiHomeNotice | null
}>

const RemovedPositionsSchema = z
  .array(z.number().int().min(1).max(MAX_TRACKS))
  .max(MAX_TRACKS)

const CURATED_RESULT_LENGTH = 8

type StoredHomeNotice = Readonly<{
  sessionId: string
  notice: AiHomeNotice
}>

function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === 'object' && value !== null
}

function isHomeNotice(value: unknown): value is AiHomeNotice {
  if (!isRecord(value)) {
    return false
  }

  return (
    (value.kind === 'progress' ||
      value.kind === 'continue' ||
      value.kind === 'preview') &&
    typeof value.noticeId === 'string' &&
    value.noticeId.length > 0 &&
    typeof value.seen === 'boolean'
  )
}

function isStoredHomeNotice(value: unknown): value is StoredHomeNotice {
  return (
    isRecord(value) &&
    typeof value.sessionId === 'string' &&
    value.sessionId.length > 0 &&
    isHomeNotice(value.notice)
  )
}

type StoredAiCredentials = Omit<
  StoredAiSession,
  'homeNotice' | 'removedPositions' | 'curatedResult' | 'attemptId'
> &
  Partial<
    Pick<StoredAiSession, 'removedPositions' | 'curatedResult' | 'attemptId'>
  >

function isStoredAiSession(value: unknown): value is StoredAiCredentials {
  if (!isRecord(value)) {
    return false
  }

  return (
    typeof value.sessionId === 'string' &&
    value.sessionId.length > 0 &&
    typeof value.accessKey === 'string' &&
    value.accessKey.length > 0 &&
    typeof value.prompt === 'string' &&
    (value.playlistTitle === null || typeof value.playlistTitle === 'string') &&
    (value.attemptId === undefined || typeof value.attemptId === 'string') &&
    (value.removedPositions === undefined ||
      RemovedPositionsSchema.safeParse(value.removedPositions).success) &&
    (value.curatedResult === undefined ||
      value.curatedResult === null ||
      (typeof value.curatedResult === 'string' &&
        value.curatedResult.length === CURATED_RESULT_LENGTH))
  )
}

function readStoredHomeNotice(): StoredHomeNotice | null {
  try {
    const raw = sessionStorage.getItem(HOME_NOTICE_STORAGE_KEY)
    if (!raw) {
      return null
    }
    const parsed: unknown = JSON.parse(raw)
    if (isStoredHomeNotice(parsed)) {
      return parsed
    }
    sessionStorage.removeItem(HOME_NOTICE_STORAGE_KEY)
    return null
  } catch {
    try {
      sessionStorage.removeItem(HOME_NOTICE_STORAGE_KEY)
    } catch {
      return null
    }
    return null
  }
}

export function writeStoredAiHomeNotice(
  sessionId: string,
  notice: AiHomeNotice | null,
): void {
  try {
    if (!notice) {
      sessionStorage.removeItem(HOME_NOTICE_STORAGE_KEY)
      return
    }
    const record: StoredHomeNotice = { sessionId, notice }
    sessionStorage.setItem(HOME_NOTICE_STORAGE_KEY, JSON.stringify(record))
  } catch {
    return
  }
}

function attachHomeNotice(
  session: Omit<StoredAiSession, 'homeNotice'>,
): StoredAiSession {
  const storedNotice = readStoredHomeNotice()
  if (!storedNotice || storedNotice.sessionId !== session.sessionId) {
    return session
  }

  return { ...session, homeNotice: storedNotice.notice }
}

export function readStoredAiSession(): StoredAiSession | null {
  try {
    const raw = sessionStorage.getItem(STORAGE_KEY)
    if (!raw) {
      return null
    }
    const parsed: unknown = JSON.parse(raw)
    if (isStoredAiSession(parsed)) {
      return attachHomeNotice({
        sessionId: parsed.sessionId,
        accessKey: parsed.accessKey,
        prompt: parsed.prompt,
        playlistTitle: parsed.playlistTitle,
        removedPositions: parsed.removedPositions ?? [],
        curatedResult: parsed.curatedResult ?? null,
        ...(parsed.attemptId ? { attemptId: parsed.attemptId } : {}),
      })
    }
    clearStoredAiSession()
    return null
  } catch {
    clearStoredAiSession()
    return null
  }
}

export function writeStoredAiSession(session: StoredAiSession): void {
  try {
    const credentials = {
      sessionId: session.sessionId,
      accessKey: session.accessKey,
      prompt: session.prompt,
      playlistTitle: session.playlistTitle,
      removedPositions: session.removedPositions,
      curatedResult: session.curatedResult,
      ...(session.attemptId ? { attemptId: session.attemptId } : {}),
    }
    sessionStorage.setItem(STORAGE_KEY, JSON.stringify(credentials))
    if (session.homeNotice !== undefined) {
      writeStoredAiHomeNotice(session.sessionId, session.homeNotice)
    }
  } catch {
    return
  }
}

export function clearStoredAiSession(): void {
  try {
    sessionStorage.removeItem(STORAGE_KEY)
    sessionStorage.removeItem(HOME_NOTICE_STORAGE_KEY)
  } catch {
    return
  }
}
