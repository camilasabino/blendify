import { useEffect, useId, useLayoutEffect, useMemo, useRef, useState } from 'react'
import { useForm, Controller, type Control } from 'react-hook-form'
import { zodResolver } from '@hookform/resolvers/zod'
import { useMutation, useQuery } from '@tanstack/react-query'
import { z } from 'zod'
import { Blend } from 'lucide-react'
import {
  api,
  getApiErrorMessage,
  type Artist,
  type Genre,
  type GenerateMixRequest,
} from '@/lib/api'
import {
  MAX_ARTISTS,
  MAX_GENRES,
  activeSelectionFilters,
  emptySelectionFilters,
  supportedSelectionFilters,
  type PopularityMode,
  type SelectionFilters,
} from '@melofuse/contracts'
import { useGenreLabel } from '@/components/genres/genre-labels'
import { useGenreMixPlaylistName } from '@/components/playlist/genre-mix-playlist-name'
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
import {
  MixArtistSource,
  MixGenreSource,
} from '@/components/playlist/mix-seed-sources'
import { PLAYLIST_RUN_COPY } from '@/components/playlist/playlist-run-copy'
import { MixRecipePanel } from '@/components/playlist/mix-recipe-panel'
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
import { useT } from '@/i18n/use-t'
import {
  estimateTrackCount,
  maxTracksPerArtist,
  maxTracksPerGenre,
  normalizeArtistName,
  PLAYLIST_TRACK_CAP,
} from '@/lib/utils'
import {
  buildDefaultPlaylistDescription,
  buildDefaultPlaylistName,
} from '@/lib/playlist-name'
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
  artistsWithArtwork,
  emptyExclusions,
  mixDraftFromRecipe,
  MIX_ARTIST_TRACKS_PER_SEED,
  MIX_GENRE_TRACKS_PER_SEED,
  omittedSeedNames,
  recipeConstraintPayload,
  type RecipeExclusionsDraft,
  type UnavailableGenre,
} from '@/lib/recipe-reuse'
import { isRunBusy, usePlaylistRunStore } from '@/stores/playlist-run-store'
import {
  RecipeDurationControl,
  RecipeExclusionList,
  RecipeOutcomeNotes,
  RecipeReuseBanner,
  RecipeReuseStatus,
  UnavailableGenreList,
} from '@/components/playlist/recipe-reuse-panel'

const DEFAULT_TRACKS_PER_ARTIST = MIX_ARTIST_TRACKS_PER_SEED
const DEFAULT_TRACKS_PER_GENRE = MIX_GENRE_TRACKS_PER_SEED

function clampedTrackCount(
  current: number,
  max: number,
  fallback: number,
): number | null {
  if (Number.isFinite(current) && current >= 1 && current <= max) {
    return null
  }
  const base = Number.isFinite(current) ? current : fallback
  return Math.min(max, Math.max(1, Math.round(base)))
}

const DEFAULT_VALUES: FormValues = {
  tracksPerArtist: DEFAULT_TRACKS_PER_ARTIST,
  tracksPerGenre: DEFAULT_TRACKS_PER_GENRE,
  popularity: 'balanced',
  orderMode: 'random',
}

type VisibleOrderMode = (typeof GENERATION_ORDER_MODES)[number]

type MixSeedMode = 'artists' | 'genres'

type FormValues = {
  tracksPerArtist: number
  tracksPerGenre: number
  popularity: PopularityMode
  orderMode: VisibleOrderMode
}

function mixValidationError(
  mode: MixSeedMode,
  artistCount: number,
  genreCount: number,
  t: ReturnType<typeof useT>,
): string | null {
  if (mode === 'artists') {
    if (artistCount === 0) {
      return t('create.addArtist')
    }
    if (artistCount > MAX_ARTISTS) {
      return t('create.maxArtists', { max: MAX_ARTISTS })
    }
    return null
  }
  if (genreCount === 0) {
    return t('create.addGenre')
  }
  if (genreCount > MAX_GENRES) {
    return t('create.maxGenres', { max: MAX_GENRES })
  }
  return null
}

function mixDisabledReason(
  mode: MixSeedMode,
  artistCount: number,
  genreCount: number,
  t: ReturnType<typeof useT>,
): string | null {
  if (mode === 'artists' && artistCount === 0) {
    return t('create.needArtist')
  }
  if (mode === 'genres' && genreCount === 0) {
    return t('create.needGenre')
  }
  return null
}

export function MixPlaylistForm() {
  const t = useT()
  const capabilities = useCapabilities()
  const playlistRun = usePlaylistRun('mix')
  const [mode, setMode] = useState<MixSeedMode>('artists')
  const [artists, setArtists] = useState<Artist[]>([])
  const [genres, setGenres] = useState<Genre[]>([])
  const [filters, setFilters] = useState<SelectionFilters>(
    emptySelectionFilters,
  )
  const [advancedExpanded, setAdvancedExpanded] = useState(false)
  const genreLabel = useGenreLabel()
  const genreMixPlaylistName = useGenreMixPlaylistName()
  const [pasteList, setPasteList] = useState('')
  const [pasteOpen, setPasteOpen] = useState(false)
  const [resolveError, setResolveError] = useState<string | null>(null)
  const [artistAdjustment, setArtistAdjustment] = useState<string | null>(null)
  const [genreAdjustment, setGenreAdjustment] = useState<string | null>(null)
  const copiedLink = useCopiedLink()
  const formRef = useRef<HTMLFormElement>(null)
  const artistSearchId = useId()
  const pasteId = useId()
  const pasteRegionId = useId()
  const pasteHintId = useId()
  const pasteErrorId = useId()
  const rootErrorId = useId()
  const formId = useId()
  const budgetId = useId()
  const reuse = useRecipeReuse('mix')
  const [exclusions, setExclusions] = useState<RecipeExclusionsDraft>(emptyExclusions)
  const [unavailableGenres, setUnavailableGenres] = useState<UnavailableGenre[]>([])
  const [targetDurationMinutes, setTargetDurationMinutes] = useState<number | null>(null)
  const [constraintNote, setConstraintNote] = useState<string | null>(null)
  const [submittedSeeds, setSubmittedSeeds] = useState<{ id: string; name: string }[]>([])
  const [suggestionsEnabled, setSuggestionsEnabled] = useState(true)
  const [hydratedKey, setHydratedKey] = useState<string | null>(null)
  const clearDraftRef = useRef<() => void>(() => {})
  const catalogQuery = useQuery({
    queryKey: ['genres', 'catalog'],
    queryFn: api.listGenres,
    enabled: reuse.generation?.kind === 'genre_mix',
    staleTime: Infinity,
  })

  const artistTrackMax = maxTracksPerArtist(artists.length)
  const genreTrackMax = maxTracksPerGenre(genres.length)

  const formSchema = useMemo(
    () =>
      z.object({
        tracksPerArtist: z.number().int().min(1).max(artistTrackMax),
        tracksPerGenre: z.number().int().min(1).max(genreTrackMax),
        popularity: z.enum(['popular', 'balanced', 'rarities']),
        orderMode: z.enum(GENERATION_ORDER_MODES),
      }),
    [artistTrackMax, genreTrackMax],
  )

  const form = useForm<FormValues>({
    resolver: zodResolver(formSchema),
    defaultValues: DEFAULT_VALUES,
  })

  useUnsavedWork(
    artists.length > 0 ||
      genres.length > 0 ||
      pasteList.trim() !== '' ||
      form.formState.isDirty,
  )

  const tracksPerArtist = form.watch('tracksPerArtist')
  const tracksPerGenre = form.watch('tracksPerGenre')
  const popularity = form.watch('popularity')
  const orderMode = form.watch('orderMode')

  const playlistName = useMemo(() => {
    if (mode === 'artists') {
      return buildDefaultPlaylistName({
        names: artists.map((a) => a.name),
        translate: t,
      })
    }
    return genreMixPlaylistName(genres, filters.region)
  }, [mode, artists, genres, filters, genreMixPlaylistName, t])

  useLayoutEffect(() => {
    const next = clampedTrackCount(
      form.getValues('tracksPerArtist'),
      artistTrackMax,
      DEFAULT_TRACKS_PER_ARTIST,
    )
    if (next === null) {
      return
    }
    form.setValue('tracksPerArtist', next, {
      shouldValidate: true,
      shouldDirty: true,
    })
    setArtistAdjustment(
      t('create.tracksAdjusted', { count: formatSongCount(next, t) }),
    )
  }, [artistTrackMax, form, t])

  useLayoutEffect(() => {
    const next = clampedTrackCount(
      form.getValues('tracksPerGenre'),
      genreTrackMax,
      DEFAULT_TRACKS_PER_GENRE,
    )
    if (next === null) {
      return
    }
    form.setValue('tracksPerGenre', next, {
      shouldValidate: true,
      shouldDirty: true,
    })
    setGenreAdjustment(
      t('create.tracksAdjusted', { count: formatSongCount(next, t) }),
    )
  }, [genreTrackMax, form, t])

  function clearReuseDraft() {
    setMode('artists')
    setArtists([])
    setGenres([])
    setUnavailableGenres([])
    setFilters(emptySelectionFilters())
    setExclusions(emptyExclusions())
    setTargetDurationMinutes(null)
    setConstraintNote(null)
    setSubmittedSeeds([])
    setSuggestionsEnabled(true)
    setAdvancedExpanded(false)
    setPasteList('')
    setPasteOpen(false)
    setResolveError(null)
    setArtistAdjustment(null)
    setGenreAdjustment(null)
    form.reset(DEFAULT_VALUES)
    form.clearErrors()
    setHydratedKey(null)
    const run = usePlaylistRunStore.getState().run
    if (run?.spec.feature === 'mix' && !isRunBusy(run)) {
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
    if (generation.kind === 'genre_mix' && !catalogQuery.data) {
      return
    }
    const key = `${reuse.userId}:${reuse.reuseId}`
    if (hydratedKey === key) {
      return
    }
    const draft = mixDraftFromRecipe(generation, catalogQuery.data?.genres ?? [])
    if (!draft) {
      return
    }
    setMode(draft.mode)
    setArtists(draft.artists)
    setGenres(draft.genres)
    setUnavailableGenres(draft.unavailableGenres)
    setFilters(draft.filters)
    setExclusions(draft.exclusions)
    setTargetDurationMinutes(draft.targetDurationMinutes)
    setConstraintNote(null)
    setSubmittedSeeds([])
    setSuggestionsEnabled(false)
    setAdvancedExpanded(activeSelectionFilters(draft.filters).length > 0)
    setPasteList('')
    setPasteOpen(false)
    setResolveError(null)
    setArtistAdjustment(null)
    setGenreAdjustment(null)
    form.reset({
      tracksPerArtist: draft.tracksPerArtist,
      tracksPerGenre: draft.tracksPerGenre,
      popularity: draft.popularity,
      orderMode: draft.orderMode,
    })
    form.clearErrors()
    setHydratedKey(key)
    const run = usePlaylistRunStore.getState().run
    if (run?.spec.feature === 'mix' && !isRunBusy(run)) {
      usePlaylistRunStore.getState().discard()
    }
  }, [
    catalogQuery.data,
    form,
    hydratedKey,
    reuse.generation,
    reuse.phase,
    reuse.reuseId,
    reuse.userId,
  ])

  const artwork = useRecipeArtwork({
    active: hydratedKey !== null && mode === 'artists' && artists.length > 0,
    scopeKey: hydratedKey,
    artistIds:
      mode === 'artists'
        ? artists.filter((artist) => !artist.imageUrl).map((artist) => artist.id)
        : [],
    trackIds: [],
  })
  const shownArtists = artistsWithArtwork(artists, artwork.artists)

  const sourceCount = mode === 'artists' ? artists.length : genres.length
  const tracksPerSource = mode === 'artists' ? tracksPerArtist : tracksPerGenre
  const estimate = useMemo(
    () => estimateTrackCount(sourceCount, tracksPerSource, PLAYLIST_TRACK_CAP),
    [sourceCount, tracksPerSource],
  )

  const selectedIds = useMemo(
    () => new Set(artists.map((a) => a.id)),
    [artists],
  )

  const resolveMutation = useMutation({
    mutationFn: (names: string[]) => api.resolveArtists(names),
    onSuccess: (data) => {
      setResolveError(null)
      setArtists((prev) => {
        const map = new Map(prev.map((a) => [a.id, a]))
        for (const artist of data.artists) {
          if (map.size >= MAX_ARTISTS) {
            break
          }
          map.set(artist.id, artist)
        }
        return Array.from(map.values())
      })
      form.clearErrors('root')
      const unresolved = data.unresolved ?? []
      setPasteList(unresolved.join('\n'))
      if (unresolved.length > 0) {
        setResolveError(
          t('create.resolveUnresolved', { names: unresolved.join(', ') }),
        )
        return
      }
      setPasteOpen(false)
    },
    onError: (error) => {
      setResolveError(
        getApiErrorMessage(error, t, 'create.resolveError'),
      )
    },
  })

  function chooseExplicitSize() {
    if (targetDurationMinutes === null) {
      return
    }
    setTargetDurationMinutes(null)
    setConstraintNote(t('reuse.durationCleared'))
  }

  function addArtist(artist: Artist) {
    setSuggestionsEnabled(true)
    setArtists((prev) => {
      const nameKey = normalizeArtistName(artist.name)
      if (
        prev.some(
          (a) =>
            a.id === artist.id || normalizeArtistName(a.name) === nameKey,
        ) ||
        prev.length >= MAX_ARTISTS
      ) {
        return prev
      }
      return [...prev, artist]
    })
    form.clearErrors('root')
  }

  function removeArtist(id: string) {
    setSuggestionsEnabled(true)
    setArtists((prev) => prev.filter((a) => a.id !== id))
  }

  function toggleGenre(genre: Genre) {
    setGenres((prev) => {
      if (prev.some((g) => g.id === genre.id)) {
        return prev.filter((g) => g.id !== genre.id)
      }
      if (prev.length >= MAX_GENRES) {
        return prev
      }
      return [...prev, genre]
    })
    form.clearErrors('root')
  }

  function removeGenre(id: string) {
    setGenres((prev) => prev.filter((g) => g.id !== id))
  }

  function handleResolve() {
    const names = pasteList
      .split('\n')
      .map((line) => line.trim())
      .filter(Boolean)
    if (names.length === 0) {
      setResolveError(t('create.resolveEmpty'))
      return
    }
    if (artists.length + names.length > MAX_ARTISTS) {
      setResolveError(t('create.resolveTooMany', { max: MAX_ARTISTS }))
      return
    }
    resolveMutation.mutate(names)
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

    const seedNames =
      mode === 'artists'
        ? artists.map((a) => a.name)
        : genres.map(genreLabel)

    const validationMessage = mixValidationError(
      mode,
      artists.length,
      genres.length,
      t,
    )
    if (validationMessage) {
      form.setError('root', { message: validationMessage })
      return
    }

    const name = playlistName
    const description = buildDefaultPlaylistDescription(seedNames, t)
    const constraints = recipeConstraintPayload(exclusions, targetDurationMinutes)
    setSubmittedSeeds(
      mode === 'artists'
        ? artists.map((artist) => ({ id: artist.id, name: artist.name }))
        : genres.map((genre) => ({ id: genre.id, name: genre.name })),
    )
    const request: GenerateMixRequest =
      mode === 'artists'
        ? {
            kind: 'artist_mix',
            name,
            description,
            artistIds: artists.map((a) => a.id),
            artists: artists.map((a) => ({
              id: a.id,
              name: a.name,
              imageUrl: a.imageUrl ?? null,
            })),
            filters: supportedSelectionFilters('artist_mix', filters),
            tracksPerSeed: values.tracksPerArtist,
            popularity: values.popularity,
            orderMode: values.orderMode,
            ...constraints,
          }
        : {
            kind: 'genre_mix',
            name,
            description,
            genreIds: genres.map((g) => g.id),
            filters: supportedSelectionFilters('genre_mix', filters),
            popularity: values.popularity,
            tracksPerSeed: values.tracksPerGenre,
            orderMode: values.orderMode,
            ...constraints,
          }

    playlistRun.start({ feature: 'mix', mode: capabilities.mode, request })
  }

  const submit = form.handleSubmit(onSubmit)

  function focusSettings() {
    window.requestAnimationFrame(() => formRef.current?.focus())
  }

  function adjustAndRecreate() {
    if (
      activeSelectionFilters(supportedSelectionFilters(mixKind, filters)).length > 0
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
    resolveMutation.reset()
    focusSettings()
  }

  const formCopy = generationFormCopy(capabilities.mode, 'mix')
  const mixKind = mode === 'artists' ? 'artist_mix' : 'genre_mix'
  const { result, progress, failure } = playlistRun
  const submittedMode = playlistRun.run?.spec.mode ?? capabilities.mode
  const workingCopy = generationFormCopy(submittedMode, 'mix')
  const isGenerating = playlistRun.isActive
  const settingsCollapse = useGenerationSettingsCollapse(
    isGenerating,
    result !== null,
  )
  const advancedSummary = useAdvancedSummary(mixKind, filters, orderMode)
  const resultGeneration = result ? outcomePlaylist(result)?.generation : null
  const settingsSummary = result && resultGeneration
    ? buildRecipeSummary(resultGeneration, outcomeTrackCount(result), t, genreLabel)
    : buildGenerationSummary(
        {
          seedNames:
            mode === 'artists'
              ? artists.map((a) => a.name)
              : genres.map(genreLabel),
          filters: supportedSelectionFilters(mixKind, filters),
          popularity,
          orderMode,
          trackCount: estimate.total,
        },
        t,
      )
  const requestedTrackCount = result ? outcomeFillRequestCount(result) : 0
  const omittedNames =
    resultGeneration &&
    (resultGeneration.kind === 'artist_mix' || resultGeneration.kind === 'genre_mix')
      ? omittedSeedNames(
          submittedSeeds,
          resultGeneration.seeds.map((seed) => seed.id),
        )
      : []
  const resultDuration =
    resultGeneration &&
    resultGeneration.targetDurationMinutes !== null &&
    resultGeneration.targetDurationMinutes > 0
      ? resultGeneration.targetDurationMinutes
      : null
  const catalogPending = reuse.generation?.kind === 'genre_mix' && catalogQuery.isPending
  const catalogFailed = reuse.generation?.kind === 'genre_mix' && catalogQuery.isError
  const recipeKey =
    reuse.userId && reuse.reuseId ? `${reuse.userId}:${reuse.reuseId}` : null
  const formReady =
    reuse.phase === 'off' ||
    (recipeKey !== null && hydratedKey === recipeKey && !catalogPending && !catalogFailed)
  const statusPhase = catalogFailed || reuse.phase === 'error'
    ? 'error'
    : reuse.phase === 'unavailable'
      ? 'unavailable'
      : 'loading'
  const failureView = runFailureView(failure, t, 'create.failed', 'mix')
  const rootError = form.formState.errors.root?.message ?? null
  let disabledReason: string | null = t('common.loading')
  if (capabilities.isResolved) {
    disabledReason = playlistRun.busyFeature
      ? t(PLAYLIST_RUN_COPY[playlistRun.busyFeature].busy)
      : mixDisabledReason(mode, artists.length, genres.length, t)
  }

  const recipe = (
    <MixRecipePanel
      source={
        mode === 'artists' ? { mode, artists: shownArtists } : { mode, genres }
      }
      filters={filters}
      popularity={popularity}
      orderMode={orderMode}
      songs={estimate.total}
      tracksPerSource={tracksPerSource}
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
        icon={Blend}
      />
    </MixRecipePanel>
  )

  return (
    <PageContainer>
      <PageHeader title={t('create.title')} description={t('create.subtitle')} />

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
              onRetry={() => {
                reuse.retry()
                if (catalogFailed) {
                  void catalogQuery.refetch()
                }
              }}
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
                label={t('create.stepSource')}
                value={mode}
                options={[
                  { value: 'artists', label: t('create.modeArtists') },
                  { value: 'genres', label: t('create.modeGenres') },
                ]}
                onChange={(value) => {
                  setMode(value)
                  form.clearErrors('root')
                }}
              />

              {mode === 'artists' ? (
                <MixArtistSource
                  artists={shownArtists}
                  artistSearchId={artistSearchId}
                  seedErrorId={rootError ? rootErrorId : undefined}
                  selectedIds={selectedIds}
                  onAddArtist={addArtist}
                  onRemoveArtist={removeArtist}
                  onClearArtists={() => setArtists([])}
                  pasteOpen={pasteOpen}
                  onTogglePaste={() => setPasteOpen((open) => !open)}
                  pasteId={pasteId}
                  pasteRegionId={pasteRegionId}
                  pasteHintId={pasteHintId}
                  pasteErrorId={pasteErrorId}
                  pasteList={pasteList}
                  onPasteChange={setPasteList}
                  onResolve={handleResolve}
                  resolvePending={resolveMutation.isPending}
                  resolveError={resolveError}
                  suggestionsEnabled={suggestionsEnabled}
                  t={t}
                />
              ) : (
                <>
                  <UnavailableGenreList
                    genres={unavailableGenres}
                    onRemove={(id) =>
                      setUnavailableGenres((current) =>
                        current.filter((genre) => genre.id !== id),
                      )
                    }
                  />
                  <MixGenreSource
                    genres={genres}
                    seedErrorId={rootError ? rootErrorId : undefined}
                    onToggleGenre={toggleGenre}
                    onRemoveGenre={removeGenre}
                    onClearGenres={() => setGenres([])}
                    t={t}
                  />
                </>
              )}

              <div className="space-y-6 border-t border-divider pt-6">
                <FamiliarityControl control={form.control} />
                <RecipeDurationControl
                  minutes={targetDurationMinutes}
                  note={constraintNote}
                  onUseSongCount={chooseExplicitSize}
                />
                {mode === 'artists' ? (
                  <TracksPerSeedField
                    id="tracksPerArtist"
                    label={t('create.tracksPerArtist')}
                    max={artistTrackMax}
                    valueText={formatSongCount(tracksPerArtist, t)}
                    control={form.control}
                    name="tracksPerArtist"
                    hint={t('create.tracksMaxPerArtist', { max: artistTrackMax })}
                    adjustment={artistAdjustment}
                    onAdjust={() => setArtistAdjustment(null)}
                    onExplicitSize={chooseExplicitSize}
                  />
                ) : (
                  <TracksPerSeedField
                    id="tracksPerGenre"
                    label={t('create.tracksPerGenre')}
                    max={genreTrackMax}
                    valueText={formatSongCount(tracksPerGenre, t)}
                    control={form.control}
                    name="tracksPerGenre"
                    hint={t('create.tracksMaxPerGenre', { max: genreTrackMax })}
                    adjustment={genreAdjustment}
                    onAdjust={() => setGenreAdjustment(null)}
                    onExplicitSize={chooseExplicitSize}
                  />
                )}
              </div>

              <RecipeExclusionList
                exclusions={exclusions}
                onRemoveArtist={(name) =>
                  setExclusions((current) => ({
                    ...current,
                    artists: current.artists.filter((artist) => artist !== name),
                  }))
                }
                onRemoveTrack={(title, artist) =>
                  setExclusions((current) => ({
                    ...current,
                    tracks: current.tracks.filter(
                      (track) => track.title !== title || track.artist !== artist,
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
                  kind={mixKind}
                  filters={filters}
                  onChange={setFilters}
                  regionHintKey="create.regionHint"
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

function TracksPerSeedField({
  id,
  label,
  hint,
  max,
  valueText,
  control,
  name,
  adjustment,
  onAdjust,
  onExplicitSize,
}: Readonly<{
  id: string
  label: string
  hint: string
  max: number
  valueText: string
  control: Control<FormValues>
  name: 'tracksPerArtist' | 'tracksPerGenre'
  adjustment: string | null
  onAdjust: () => void
  onExplicitSize: () => void
}>) {
  return (
    <Controller
      control={control}
      name={name}
      render={({ field }) => (
        <RangeSlider
          id={id}
          label={label}
          hint={hint}
          min={1}
          max={max}
          value={field.value}
          valueText={valueText}
          adjustment={adjustment}
          onChange={(next) => {
            onAdjust()
            onExplicitSize()
            field.onChange(next)
          }}
          onBlur={field.onBlur}
        />
      )}
    />
  )
}
