const STORAGE_KEY = 'blendify.aiSession'
const HOME_NOTICE_STORAGE_KEY = 'blendify.aiHomeNotice'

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
  homeNotice?: AiHomeNotice | null
}>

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

function isStoredAiSession(value: unknown): value is Omit<
  StoredAiSession,
  'homeNotice'
> {
  if (!isRecord(value)) {
    return false
  }

  return (
    typeof value.sessionId === 'string' &&
    value.sessionId.length > 0 &&
    typeof value.accessKey === 'string' &&
    value.accessKey.length > 0 &&
    typeof value.prompt === 'string' &&
    (value.playlistTitle === null || typeof value.playlistTitle === 'string')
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
