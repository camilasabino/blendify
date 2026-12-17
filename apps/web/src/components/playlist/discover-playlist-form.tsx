import { useEffect, useId, useMemo, useRef, useState } from 'react'
import { useForm, Controller } from 'react-hook-form'
import { zodResolver } from '@hookform/resolvers/zod'
import { z } from 'zod'
import { Compass } from 'lucide-react'
import {
  type Artist,
  type GenerateDiscoverRequest,
} from '@/lib/api'
import {
  MAX_TRACKS,
  MIN_DISCOVER_TRACKS,
  DiscoverTrackTargetSchema,
  activeSelectionFilters,
  emptySelectionFilters,
  supportedSelectionFilters,
  type SelectionFilters,
} from '@melofuse/contracts'
import {
  DiscoverRecipePanel,
  type DiscoverRecipeSeed,
} from '@/components/playlist/discover-recipe-panel'
import {
  DiscoverSeedField,
  type DiscoverSeedMode,
} from '@/components/playlist/discover-seed-field'
import { GenerationResultPanel } from '@/components/playlist/generation-result-panel'
import { AdvancedOptions } from '@/components/playlist/generation-advanced'
import { useAdvancedSummary } from '@/components/playlist/use-advanced-summary'
import {
  FamiliarityControl,
  GENERATION_ORDER_MODES,
  GenerationSettingsCollapse,
  GenerationSubmitBar,
  GenerationWorkspace,
  OrderControl,
} from '@/components/playlist/generation-form-shared'
import { runFailureView } from '@/components/playlist/generation-result-helpers'
import { PLAYLIST_RUN_COPY } from '@/components/playlist/playlist-run-copy'
import { ReplacePreviewDialog } from '@/components/playlist/replace-preview-dialog'
import { ResultFilterFields } from '@/components/playlist/result-filter-fields'
import {
  buildGenerationSummary,
  buildRecipeSummary,
  generationFormCopy,
  recreateNote,
} from '@/components/playlist/generation-options'
import { PageContainer } from '@/components/ui/page-container'
import { PageHeader } from '@/components/ui/page-header'
import { RangeSlider } from '@/components/ui/range-slider'
import { SegmentedControl } from '@/components/ui/segmented-control'
import { useGenreLabel } from '@/components/genres/genre-labels'
import { useT } from '@/i18n/use-t'
import { formatCreditedArtists } from '@/lib/utils'
import { useCapabilities } from '@/hooks/use-capabilities'
import { useCopiedLink } from '@/hooks/use-generation-feedback'
import {
  outcomeFillRequestCount,
  outcomePlaylist,
  outcomeTrackCount,
} from '@/lib/playlist-generation'
import { useGenerationSettingsCollapse } from '@/hooks/use-generation-settings-collapse'
import { usePlaylistRun } from '@/hooks/use-playlist-run'
import { useRecipeArtwork } from '@/hooks/use-recipe-artwork'
import { useRecipeReuse } from '@/hooks/use-recipe-reuse'
import { useUnsavedWork } from '@/hooks/use-unsaved-work'
import { formatSongCount } from '@/lib/song-count'
import {
  DISCOVER_TRACK_COUNT,
  artistWithArtwork,
  discoverDraftFromRecipe,
  discoverTrackRequestSeed,
  emptyExclusions,
  omittedSeedNames,
  recipeConstraintPayload,
  trackWithArtwork,
  type DiscoverTrackSeed,
  type RecipeExclusionsDraft,
} from '@/lib/recipe-reuse'
import { isRunBusy, usePlaylistRunStore } from '@/stores/playlist-run-store'
import {
  RecipeDurationControl,
  RecipeExclusionList,
  RecipeOutcomeNotes,
  RecipeReuseBanner,
  RecipeReuseStatus,
} from '@/components/playlist/recipe-reuse-panel'

type SeedMode = DiscoverSeedMode

const DEFAULT_DISCOVER_TRACK_COUNT = DISCOVER_TRACK_COUNT

const formSchema = z.object({
  popularity: z.enum(['popular', 'balanced', 'rarities']),
  targetTrackCount: DiscoverTrackTargetSchema,
  orderMode: z.enum(GENERATION_ORDER_MODES),
})

type FormValues = z.infer<typeof formSchema>

const DEFAULT_VALUES: FormValues = {
  popularity: 'balanced',
  targetTrackCount: DEFAULT_DISCOVER_TRACK_COUNT,
  orderMode: 'random',
}

function discoverDisabledReason(
  seedMode: SeedMode,
  hasArtist: boolean,
  hasTrack: boolean,
  t: ReturnType<typeof useT>,
): string | null {
  if (seedMode === 'artist' && !hasArtist) {
    return t('discover.needArtist')
  }
  if (seedMode === 'track' && !hasTrack) {
    return t('discover.needTrack')
  }
  return null
}

export function DiscoverPlaylistForm() {
  const t = useT()
  const genreLabel = useGenreLabel()
  const capabilities = useCapabilities()
  const playlistRun = usePlaylistRun('discover')
  const [seedMode, setSeedMode] = useState<SeedMode>('artist')
  const [artist, setArtist] = useState<Artist | null>(null)
  const [track, setTrack] = useState<DiscoverTrackSeed | null>(null)
  const reuse = useRecipeReuse('discover')
  const [exclusions, setExclusions] = useState<RecipeExclusionsDraft>(emptyExclusions)
  const [targetDurationMinutes, setTargetDurationMinutes] = useState<number | null>(null)
  const [constraintNote, setConstraintNote] = useState<string | null>(null)
  const [submittedSeeds, setSubmittedSeeds] = useState<{ id: string; name: string }[]>([])
  const [hydratedKey, setHydratedKey] = useState<string | null>(null)
  const clearDraftRef = useRef<() => void>(() => {})
  const [filters, setFilters] = useState<SelectionFilters>(emptySelectionFilters)
  const [advancedExpanded, setAdvancedExpanded] = useState(false)
  const copiedLink = useCopiedLink()
  const formRef = useRef<HTMLFormElement>(null)
  const seedSearchId = useId()
  const rootErrorId = useId()
  const formId = useId()
  const budgetId = useId()

  const form = useForm<FormValues>({
    resolver: zodResolver(formSchema),
    defaultValues: DEFAULT_VALUES,
  })

  useUnsavedWork(artist !== null || track !== null || form.formState.isDirty)

  function clearReuseDraft() {
    setSeedMode('artist')
    setArtist(null)
    setTrack(null)
    setFilters(emptySelectionFilters())
    setExclusions(emptyExclusions())
    setTargetDurationMinutes(null)
    setConstraintNote(null)
    setSubmittedSeeds([])
    setAdvancedExpanded(false)
    form.reset(DEFAULT_VALUES)
    form.clearErrors()
    setHydratedKey(null)
    const run = usePlaylistRunStore.getState().run
    if (run?.spec.feature === 'discover' && !isRunBusy(run)) {
      usePlaylistRunStore.getState().discard()
    }
  }

  clearDraftRef.current = clearReuseDraft

  useEffect(() => {
    if (reuse.phase === 'off') {
      if (hydratedKey !== null) {
        clearDraftRef.current()
      }
      return
    }
    const generation = reuse.generation
    if (reuse.phase !== 'ready' || !generation || !reuse.reuseId || !reuse.userId) {
      return
    }
    const key = `${reuse.userId}:${reuse.reuseId}`
    if (hydratedKey === key) {
      return
    }
    const draft = discoverDraftFromRecipe(generation)
    if (!draft) {
      return
    }
    setSeedMode(draft.seedMode)
    setArtist(draft.artist)
    setTrack(draft.track)
    setFilters(draft.filters)
    setExclusions(draft.exclusions)
    setTargetDurationMinutes(draft.targetDurationMinutes)
    setConstraintNote(null)
    setSubmittedSeeds([])
    setAdvancedExpanded(activeSelectionFilters(draft.filters).length > 0)
    form.reset({
      popularity: draft.popularity,
      targetTrackCount: draft.targetTrackCount,
      orderMode: draft.orderMode,
    })
    form.clearErrors()
    setHydratedKey(key)
    const run = usePlaylistRunStore.getState().run
    if (run?.spec.feature === 'discover' && !isRunBusy(run)) {
      usePlaylistRunStore.getState().discard()
    }
  }, [form, hydratedKey, reuse.generation, reuse.phase, reuse.reuseId, reuse.userId])

  const artwork = useRecipeArtwork({
    active:
      hydratedKey !== null &&
      ((seedMode === 'artist' && artist !== null) || (seedMode === 'track' && track !== null)),
    scopeKey: hydratedKey,
    artistIds: seedMode === 'artist' && artist && !artist.imageUrl ? [artist.id] : [],
    trackIds: seedMode === 'track' && track && !track.albumImageUrl ? [track.id] : [],
  })
  const shownArtist = artist ? artistWithArtwork(artist, artwork.artists) : null
  const shownTrack = trackWithArtwork(track, artwork.tracks)

  const selectedArtistIds = useMemo(
    () => new Set(artist ? [artist.id] : []),
    [artist],
  )
  const selectedTrackIds = useMemo(
    () => new Set(track ? [track.id] : []),
    [track],
  )

  function changeSeedMode(next: SeedMode) {
    setSeedMode(next)
    form.clearErrors('root')
  }

  function selectArtist(next: Artist) {
    setArtist(next)
    form.clearErrors('root')
    playlistRun.dismiss()
  }

  function selectTrack(next: DiscoverTrackSeed) {
    setTrack(next)
    form.clearErrors('root')
    playlistRun.dismiss()
  }

  function chooseExplicitSize() {
    if (targetDurationMinutes === null) {
      return
    }
    setTargetDurationMinutes(null)
    setConstraintNote(t('reuse.durationCleared'))
  }

  function onSubmit(values: FormValues) {
    if (playlistRun.isActive || playlistRun.busyFeature || !capabilities.isResolved) {
      return
    }
    if (
      reuse.phase !== 'off' &&
      hydratedKey !== `${reuse.userId}:${reuse.reuseId}`
    ) {
      return
    }
    if (seedMode === 'artist' && !artist) {
      form.setError('root', { message: t('discover.addArtist') })
      return
    }
    if (seedMode === 'track' && !track) {
      form.setError('root', { message: t('discover.addTrack') })
      return
    }

    const sharedBase = {
      targetTrackCount: values.targetTrackCount,
      filters,
      popularity: values.popularity,
      orderMode: values.orderMode,
      ...recipeConstraintPayload(exclusions, targetDurationMinutes),
    }
    setSubmittedSeeds(
      seedMode === 'track' && track
        ? [{ id: track.id, name: track.name }]
        : artist
          ? [{ id: artist.id, name: artist.name }]
          : [],
    )
    let request: GenerateDiscoverRequest
    if (seedMode === 'track' && track) {
      request = {
        kind: 'discover_track',
        trackId: track.id,
        track: discoverTrackRequestSeed(track),
        description: t('playlist.discoverDescription.track', {
          seed: track.name,
          artist: track.artistName,
        }),
        ...sharedBase,
      }
    } else if (artist) {
      request = {
        kind: 'discover_artist',
        artistId: artist.id,
        artist: {
          id: artist.id,
          name: artist.name,
          imageUrl: artist.imageUrl ?? null,
        },
        description: t('playlist.discoverDescription.artist', {
          seed: artist.name,
        }),
        ...sharedBase,
      }
    } else {
      return
    }

    playlistRun.start({ feature: 'discover', mode: capabilities.mode, request })
  }

  const submit = form.handleSubmit(onSubmit)

  function focusSeedSearch() {
    window.requestAnimationFrame(() =>
      document.getElementById(seedSearchId)?.focus(),
    )
  }

  function focusSettings() {
    window.requestAnimationFrame(() => formRef.current?.focus())
  }

  function adjustAndRecreate() {
    if (
      activeSelectionFilters(supportedSelectionFilters(discoverKind, filters))
        .length > 0
    ) {
      setAdvancedExpanded(true)
    }
    settingsCollapse.expandSettings()
    focusSettings()
  }

  function createAnother() {
    clearReuseDraft()
    reuse.leave()
    copiedLink.reset()
    focusSettings()
  }

  const formCopy = generationFormCopy(capabilities.mode, 'discover')
  const discoverKind = seedMode === 'artist' ? 'discover_artist' : 'discover_track'
  const { result, progress, failure } = playlistRun
  const submittedMode = playlistRun.run?.spec.mode ?? capabilities.mode
  const workingCopy = generationFormCopy(submittedMode, 'discover')
  const isGenerating = playlistRun.isActive
  const settingsCollapse = useGenerationSettingsCollapse(
    isGenerating,
    result !== null,
  )
  const seedName = seedMode === 'artist' ? artist?.name : track?.name
  const targetTrackCount = form.watch('targetTrackCount')
  const popularity = form.watch('popularity')
  const orderMode = form.watch('orderMode')
  const advancedSummary = useAdvancedSummary(discoverKind, filters, orderMode)
  const resultGeneration = result ? outcomePlaylist(result)?.generation : null
  const settingsSummary = result && resultGeneration
    ? buildRecipeSummary(resultGeneration, outcomeTrackCount(result), t, genreLabel)
    : buildGenerationSummary(
        {
          seedNames: seedName ? [seedName] : [],
          filters,
          popularity,
          orderMode,
          trackCount: targetTrackCount,
        },
        t,
      )
  let recipeSeed: DiscoverRecipeSeed | null = null
  if (seedMode === 'artist' && shownArtist) {
    recipeSeed = { kind: 'artist', name: shownArtist.name, imageUrl: shownArtist.imageUrl }
  } else if (seedMode === 'track' && shownTrack) {
    recipeSeed = {
      kind: 'track',
      name: shownTrack.name,
      imageUrl: shownTrack.albumImageUrl,
      credit: formatCreditedArtists(shownTrack),
      explicit: shownTrack.explicit,
    }
  }

  const requestedTrackCount = result ? outcomeFillRequestCount(result) : 0
  const omittedNames =
    resultGeneration &&
    (resultGeneration.kind === 'discover_artist' || resultGeneration.kind === 'discover_track')
      ? omittedSeedNames(submittedSeeds, [resultGeneration.seed.id])
      : []
  const resultDuration =
    resultGeneration &&
    resultGeneration.targetDurationMinutes !== null &&
    resultGeneration.targetDurationMinutes > 0
      ? resultGeneration.targetDurationMinutes
      : null
  const recipeKey =
    reuse.userId && reuse.reuseId ? `${reuse.userId}:${reuse.reuseId}` : null
  const formReady = reuse.phase === 'off' || (recipeKey !== null && hydratedKey === recipeKey)
  const statusPhase =
    reuse.phase === 'error' ? 'error' : reuse.phase === 'unavailable' ? 'unavailable' : 'loading'
  const failureView = runFailureView(failure, t, 'discover.failed', 'discover')
  const rootError = form.formState.errors.root?.message ?? null
  let disabledReason: string | null = t('common.loading')
  if (capabilities.isResolved) {
    disabledReason = playlistRun.busyFeature
      ? t(PLAYLIST_RUN_COPY[playlistRun.busyFeature].busy)
      : discoverDisabledReason(seedMode, Boolean(artist), Boolean(track), t)
  }

  const recipe = (
    <DiscoverRecipePanel
      seed={recipeSeed}
      kind={discoverKind}
      filters={filters}
      popularity={popularity}
      orderMode={orderMode}
      songs={targetTrackCount}
      budgetId={budgetId}
    >
      <GenerationSubmitBar
        formId={formId}
        isGenerating={isGenerating}
        disabledReason={disabledReason}
        error={rootError}
        errorId={rootErrorId}
        idleLabel={result ? t(formCopy.generateNew) : t(formCopy.generate)}
        busyLabel={t(formCopy.generating)}
        describedBy={budgetId}
        icon={Compass}
      />
    </DiscoverRecipePanel>
  )

  return (
    <PageContainer>
      <PageHeader title={t('discover.title')} description={t('discover.subtitle')} />

      <GenerationWorkspace aside={!formReady || settingsCollapse.collapsed ? null : recipe}>
        <div
          ref={settingsCollapse.resultPanelRef}
          tabIndex={-1}
          className="scroll-mt-24 outline-none empty:hidden"
        >
          <RecipeOutcomeNotes
            omittedNames={omittedNames}
            durationMinutes={resultDuration}
          />
          <GenerationResultPanel
            mode={submittedMode}
            isGenerating={isGenerating}
            result={result}
            progress={progress}
            failure={failureView}
            requestedTrackCount={requestedTrackCount}
            workingTitleKey={workingCopy.workingTitle}
            workingHintKey={workingCopy.workingHint}
            requestStarted={playlistRun.isActive}
            preparedTransfer={playlistRun.preparedTransfer}
            onTransferPrepared={playlistRun.attachTransfer}
            editing={
              playlistRun.curation
                ? {
                    curation: playlistRun.curation,
                    canEdit: playlistRun.canEditTracks,
                    onChange: playlistRun.setCuration,
                  }
                : null
            }
            spotify={
              playlistRun.spotifySession && playlistRun.run
                ? {
                    session: playlistRun.spotifySession,
                    actions: playlistRun.spotifyActions,
                    focusOnArrival: !playlistRun.run.seen,
                  }
                : null
            }
            copied={copiedLink.copied}
            onCopy={(url) => void copiedLink.copy(url)}
            onRetry={() => void playlistRun.rerun()}
            onAdjust={adjustAndRecreate}
            onCreateAnother={createAnother}
          />
        </div>

        <GenerationSettingsCollapse
          active={settingsCollapse.isActive}
          collapsed={settingsCollapse.collapsed}
          onToggle={settingsCollapse.toggleSettings}
          summary={settingsSummary}
          note={recreateNote(result, playlistRun.spotifySession, t)}
        >
          {formReady ? null : (
            <RecipeReuseStatus
              phase={statusPhase}
              onLeave={createAnother}
              onRetry={reuse.retry}
            />
          )}
          {formReady && reuse.phase === 'ready' ? (
            <RecipeReuseBanner onLeave={createAnother} />
          ) : null}
          {formReady ? (
          <form
            id={formId}
            ref={formRef}
            tabIndex={-1}
            onSubmit={(event) => void submit(event)}
            className="outline-none"
          >
            <fieldset
              disabled={isGenerating}
              className="min-w-0 space-y-6 rounded-panel border border-divider bg-panel p-5 shadow-panel sm:p-6"
            >
              <SegmentedControl
                label={t('discover.stepSeed')}
                value={seedMode}
                options={[
                  { value: 'artist', label: t('discover.modeArtist') },
                  { value: 'track', label: t('discover.modeTrack') },
                ]}
                onChange={changeSeedMode}
              />

              <DiscoverSeedField
                seedMode={seedMode}
                artist={shownArtist}
                track={shownTrack}
                seedSearchId={seedSearchId}
                seedErrorId={rootError ? rootErrorId : undefined}
                selectedArtistIds={selectedArtistIds}
                selectedTrackIds={selectedTrackIds}
                onSelectArtist={selectArtist}
                onSelectTrack={selectTrack}
                onRemoveArtist={() => {
                  setArtist(null)
                  focusSeedSearch()
                }}
                onRemoveTrack={() => {
                  setTrack(null)
                  focusSeedSearch()
                }}
                t={t}
              />

              <div className="space-y-6 border-t border-divider pt-6">
                <FamiliarityControl control={form.control} />
                <Controller
                  control={form.control}
                  name="targetTrackCount"
                  render={({ field }) => (
                    <RangeSlider
                      id="discoverTargetTrackCount"
                      label={t('discover.stepDetails')}
                      min={MIN_DISCOVER_TRACKS}
                      max={MAX_TRACKS}
                      value={field.value}
                      valueText={formatSongCount(field.value, t)}
                      onChange={(next) => {
                        chooseExplicitSize()
                        field.onChange(next)
                      }}
                      onBlur={field.onBlur}
                    />
                  )}
                />
              </div>

              <RecipeDurationControl
                minutes={targetDurationMinutes}
                note={constraintNote}
                onUseSongCount={chooseExplicitSize}
              />
              <RecipeExclusionList
                exclusions={exclusions}
                onRemoveArtist={(name) =>
                  setExclusions((current) => ({
                    ...current,
                    artists: current.artists.filter((artistName) => artistName !== name),
                  }))
                }
                onRemoveTrack={(title, artistName) =>
                  setExclusions((current) => ({
                    ...current,
                    tracks: current.tracks.filter(
                      (item) => item.title !== title || item.artist !== artistName,
                    ),
                  }))
                }
              />

              <AdvancedOptions
                expanded={advancedExpanded}
                onToggle={() => setAdvancedExpanded((expanded) => !expanded)}
                summary={advancedSummary}
              >
                <OrderControl control={form.control} />
                <ResultFilterFields
                  kind={discoverKind}
                  filters={filters}
                  onChange={setFilters}
                  regionHintKey="discover.regionHint"
                />
              </AdvancedOptions>
            </fieldset>
          </form>
          ) : null}
        </GenerationSettingsCollapse>
      </GenerationWorkspace>

      <ReplacePreviewDialog
        replaced={playlistRun.pendingReplacement}
        onConfirm={playlistRun.confirmReplacement}
        onCancel={playlistRun.cancelReplacement}
      />
    </PageContainer>
  )
}
