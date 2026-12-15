import { useEffect, useRef, useState } from 'react'
import type {
  AiIntentSummary,
  AiSessionDestinationDto,
  PlaylistTransferDto,
  PublishAiPlaylistRequest,
} from '@blendify/contracts'
import { SoundiizTransfer } from '@/components/playlist/transfer-action'
import { SpotifyDestinationOutcome } from '@/components/spotify-destination/spotify-destination-outcome'
import { SpotifySavePanel } from '@/components/spotify-destination/spotify-save-panel'
import { isSpotifyDestination } from './ai-destination-state'
import { useT } from '@/i18n/use-t'
import { AiPublishOutcomeUnknownError } from '@/lib/ai-publish'
import type { AppMode } from '@/lib/capabilities'
import { readPersistToLibraryPreference } from '@/lib/persist-to-library-preference'
import { renderPlaylistCoverBase64, type PlaylistCoverKind } from '@/lib/playlist-cover'

type AiPlaylistDestinationProps = Readonly<{
  mode: AppMode
  intentKind: AiIntentSummary['kind']
  title: string
  destination: AiSessionDestinationDto | null
  transferAvailable: boolean
  isPublishing: boolean
  publishError: unknown
  blockedBy: string | null
  onPublish: (input: PublishAiPlaylistRequest) => void
  onPrepareTransfer: (name: string) => Promise<PlaylistTransferDto>
}>

export function AiPlaylistDestination({
  mode,
  intentKind,
  title,
  destination,
  transferAvailable,
  isPublishing,
  publishError,
  blockedBy,
  onPublish,
  onPrepareTransfer,
}: AiPlaylistDestinationProps) {
  const [publishRequested, setPublishRequested] = useState(false)

  if (isSpotifyDestination(destination)) {
    return (
      <SpotifyDestinationOutcome destination={destination} focusOnSettle={publishRequested} />
    )
  }
  if (mode === 'spotify') {
    return (
      <AiSpotifyPublish
        intentKind={intentKind}
        title={title}
        isPublishing={isPublishing}
        error={publishError}
        blockedBy={blockedBy}
        onPublish={(input) => {
          setPublishRequested(true)
          onPublish(input)
        }}
      />
    )
  }
  if (!transferAvailable) {
    return null
  }
  return (
    <SoundiizTransfer
      prepare={() => onPrepareTransfer(title)}
      preparedTransfer={destination?.transfer ?? null}
      blockedBy={blockedBy}
    />
  )
}

function coverKind(kind: AiIntentSummary['kind']): PlaylistCoverKind {
  return kind === 'artist_mix' || kind === 'genre_mix' ? 'mix' : 'discover'
}

function AiSpotifyPublish({
  intentKind,
  title,
  isPublishing,
  error,
  blockedBy,
  onPublish,
}: Readonly<{
  intentKind: AiIntentSummary['kind']
  title: string
  isPublishing: boolean
  error: unknown
  blockedBy: string | null
  onPublish: (input: PublishAiPlaylistRequest) => void
}>) {
  const t = useT()
  const [isPreparing, setIsPreparing] = useState(false)
  const isRequesting = useRef(false)
  const persistToLibrary = readPersistToLibraryPreference()
  const isBusy = isPreparing || isPublishing
  const isOutcomeUnknown = error instanceof AiPublishOutcomeUnknownError

  useEffect(() => {
    if (!isPublishing) {
      isRequesting.current = false
    }
  }, [isPublishing])

  async function save() {
    if (isBusy || isRequesting.current) {
      return
    }
    isRequesting.current = true
    setIsPreparing(true)
    let coverImageBase64: string | undefined
    try {
      coverImageBase64 = await renderPlaylistCoverBase64({ title, kind: coverKind(intentKind) })
    } catch {
      coverImageBase64 = undefined
    }
    setIsPreparing(false)
    onPublish({ name: title, persistToLibrary, coverImageBase64 })
  }

  return (
    <SpotifySavePanel
      isBusy={isBusy}
      failure={error && !isOutcomeUnknown ? { error } : null}
      persistToLibrary={persistToLibrary}
      blockedBy={blockedBy}
      onSave={() => void save()}
    >
      {isOutcomeUnknown && !isBusy ? (
        <p role="alert" className="text-sm leading-relaxed text-danger">
          {t('ai.destination.outcomeUnknown')}
        </p>
      ) : null}
    </SpotifySavePanel>
  )
}
