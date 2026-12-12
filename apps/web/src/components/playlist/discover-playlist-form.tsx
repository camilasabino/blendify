import { useId, useMemo, useRef, useState, type ReactNode } from 'react'
import { useForm, Controller } from 'react-hook-form'
import { zodResolver } from '@hookform/resolvers/zod'
import { z } from 'zod'
import { Compass, X } from 'lucide-react'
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
  type TrackDto,
} from '@blendify/contracts'
import { ArtistSearch } from '@/components/artists/artist-search'
import { TrackTitle } from '@/components/brand/explicit-badge'
import { SpotifyArtwork } from '@/components/brand/spotify-artwork'
import { SpotifyLink } from '@/components/brand/spotify-link'
import { TrackSearch } from '@/components/tracks/track-search'
import { GenerationResultPanel } from '@/components/playlist/generation-result-panel'
import {
  GENERATION_ORDER_MODES,
  GenerationSettingsCollapse,
  GenerationSubmitBar,
  OrderModeSection,
  PopularityModeSection,
} from '@/components/playlist/generation-form-shared'
import { runFailureView } from '@/components/playlist/generation-result-helpers'
import { PLAYLIST_RUN_COPY } from '@/components/playlist/playlist-run-copy'
import { ReplacePreviewDialog } from '@/components/playlist/replace-preview-dialog'
import { ResultFiltersSection } from '@/components/playlist/result-filters-section'
import {
  buildGenerationSummary,
  buildRecipeSummary,
  generationFormCopy,
  recreateNote,
} from '@/components/playlist/generation-options'
import { Label } from '@/components/ui/label'
import { PageContainer } from '@/components/ui/page-container'
import { PageHeader } from '@/components/ui/page-header'
import { FormSection } from '@/components/ui/form-section'
import { RangeSlider } from '@/components/ui/range-slider'
import { SegmentedControl } from '@/components/ui/segmented-control'
import { useGenreLabel } from '@/components/genres/genre-labels'
import { useT } from '@/i18n/use-t'
import { artistSpotifyUrl, trackSpotifyUrl } from '@/lib/spotify-links'
import { cn, focusRing, formatCreditedArtists } from '@/lib/utils'
import { useCapabilities } from '@/hooks/use-capabilities'
import { useCopiedLink } from '@/hooks/use-generation-feedback'
import {
  outcomePlaylist,
  outcomeRequestedTrackCount,
  outcomeTrackCount,
} from '@/lib/playlist-generation'
import { useGenerationSettingsCollapse } from '@/hooks/use-generation-settings-collapse'
import { usePlaylistRun } from '@/hooks/use-playlist-run'
import { formatSongCount } from '@/lib/song-count'

type SeedMode = 'artist' | 'track'

const DEFAULT_DISCOVER_TRACK_COUNT = 10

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

function DiscoverSeedField({
  seedMode,
  artist,
  track,
  seedSearchId,
  seedErrorId,
  selectedArtistIds,
  selectedTrackIds,
  onSelectArtist,
  onSelectTrack,
  onRemoveArtist,
  onRemoveTrack,
  t,
}: Readonly<{
  seedMode: SeedMode
  artist: Artist | null
  track: TrackDto | null
  seedSearchId: string
  seedErrorId?: string
  selectedArtistIds: Set<string>
  selectedTrackIds: Set<string>
  onSelectArtist: (artist: Artist) => void
  onSelectTrack: (track: TrackDto) => void
  onRemoveArtist: () => void
  onRemoveTrack: () => void
  t: ReturnType<typeof useT>
}>) {
  if (seedMode === 'artist') {
    return (
      <div className="space-y-3">
        <Label htmlFor={artist ? undefined : seedSearchId}>
          {t('discover.artist')}
        </Label>
        {artist ? (
          <SelectedSeed
            imageUrl={artist.imageUrl}
            title={artist.name}
            action={
              <SpotifyLink
                href={artistSpotifyUrl(artist)}
                label={t('spotify.openArtist', { name: artist.name })}
              />
            }
            imageRounded
            removeLabel={t('create.removeArtist', { name: artist.name })}
            onRemove={onRemoveArtist}
          />
        ) : (
          <ArtistSearch
            inputId={seedSearchId}
            errorId={seedErrorId}
            selectedIds={selectedArtistIds}
            onSelect={onSelectArtist}
          />
        )}
      </div>
    )
  }
  return (
    <div className="space-y-3">
      <Label htmlFor={track ? undefined : seedSearchId}>
        {t('discover.track')}
      </Label>
      {track ? (
        <SelectedSeed
          imageUrl={track.albumImageUrl}
          title={track.name}
          subtitle={formatCreditedArtists(track)}
          explicit={track.explicit}
          action={
            <SpotifyLink
              href={trackSpotifyUrl(track)}
              label={t('guestResult.openTrackInSpotify', {
                track: track.name,
                artists: formatCreditedArtists(track),
              })}
            />
          }
          removeLabel={t('discover.removeTrack', { name: track.name })}
          onRemove={onRemoveTrack}
        />
      ) : (
        <TrackSearch
          inputId={seedSearchId}
          errorId={seedErrorId}
          selectedIds={selectedTrackIds}
          onSelect={onSelectTrack}
        />
      )}
    </div>
  )
}

export function DiscoverPlaylistForm() {
  const t = useT()
  const genreLabel = useGenreLabel()
  const capabilities = useCapabilities()
  const playlistRun = usePlaylistRun('discover')
  const [seedMode, setSeedMode] = useState<SeedMode>('artist')
  const [artist, setArtist] = useState<Artist | null>(null)
  const [track, setTrack] = useState<TrackDto | null>(null)
  const [filters, setFilters] = useState<SelectionFilters>(emptySelectionFilters)
  const [filtersExpanded, setFiltersExpanded] = useState(false)
  const copiedLink = useCopiedLink()
  const formRef = useRef<HTMLFormElement>(null)
  const seedSearchId = useId()
  const rootErrorId = useId()

  const form = useForm<FormValues>({
    resolver: zodResolver(formSchema),
    defaultValues: DEFAULT_VALUES,
  })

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

  function selectTrack(next: TrackDto) {
    setTrack(next)
    form.clearErrors('root')
    playlistRun.dismiss()
  }

  function onSubmit(values: FormValues) {
    if (playlistRun.isActive || playlistRun.busyFeature || !capabilities.isResolved) {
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
    }
    let request: GenerateDiscoverRequest
    if (seedMode === 'track' && track) {
      request = {
        kind: 'discover_track',
        trackId: track.id,
        track: {
          id: track.id,
          name: track.name,
          artistId: track.artistId,
          artistName: track.artistName,
          albumImageUrl: track.albumImageUrl ?? null,
          uri: track.uri,
          durationMs: track.durationMs,
          popularity: track.popularity,
        },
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
      setFiltersExpanded(true)
    }
    settingsCollapse.expandSettings()
    focusSettings()
  }

  function createAnother() {
    setSeedMode('artist')
    setArtist(null)
    setTrack(null)
    setFilters(emptySelectionFilters())
    setFiltersExpanded(false)
    playlistRun.dismiss()
    copiedLink.reset()
    form.reset(DEFAULT_VALUES)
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
  const resultGeneration = result ? outcomePlaylist(result)?.generation : null
  const settingsSummary = result && resultGeneration
    ? buildRecipeSummary(resultGeneration, outcomeTrackCount(result), t, genreLabel)
    : buildGenerationSummary(
        {
          seedNames: seedName ? [seedName] : [],
          filters,
          popularity: form.watch('popularity'),
          orderMode: form.watch('orderMode'),
          trackCount: targetTrackCount,
        },
        t,
      )
  const estimateSummary = seedName
    ? [
        targetTrackCount === 1
          ? t('create.estimateSongsOne')
          : t('create.estimateSongs', { count: targetTrackCount }),
        t('discover.summarySeed', { seed: seedName }),
      ].join(' · ')
    : null

  const requestedTrackCount = result ? outcomeRequestedTrackCount(result) : 0
  const failureView = runFailureView(failure, t, 'discover.failed', 'discover')
  const rootError = form.formState.errors.root?.message ?? null
  let disabledReason: string | null = t('common.loading')
  if (capabilities.isResolved) {
    disabledReason = playlistRun.busyFeature
      ? t(PLAYLIST_RUN_COPY[playlistRun.busyFeature].busy)
      : discoverDisabledReason(seedMode, Boolean(artist), Boolean(track), t)
  }

  return (
    <PageContainer width="form">
      <PageHeader
        eyebrow={t('discover.eyebrow')}
        title={t('discover.title')}
        description={t('discover.subtitle')}
      />

      <div
        ref={settingsCollapse.resultPanelRef}
        tabIndex={-1}
        className="scroll-mt-24 outline-none empty:hidden"
      >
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
        <form
          ref={formRef}
          tabIndex={-1}
          onSubmit={(event) => void submit(event)}
          className="space-y-8 outline-none"
        >
          <fieldset
            disabled={isGenerating}
            className="min-w-0 space-y-8"
          >
            <FormSection
              step={1}
              accent="amber"
              title={t('discover.stepSeed')}
            >
              <SegmentedControl
                layout="grid"
                className="w-full"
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
                artist={artist}
                track={track}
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
            </FormSection>

            <PopularityModeSection control={form.control} step={2} />

            <ResultFiltersSection
              step={3}
              kind={discoverKind}
              filters={filters}
              onChange={setFilters}
              expanded={filtersExpanded}
              onToggle={() => setFiltersExpanded((expanded) => !expanded)}
              regionHintKey="discover.regionHint"
            />

            <FormSection step={4} title={t(formCopy.detailsTitle)}>
              <div className="divide-y divide-divider">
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
                      onChange={field.onChange}
                      onBlur={field.onBlur}
                    />
                  )}
                />
              </div>
            </FormSection>

            <OrderModeSection control={form.control} step={5} />
          </fieldset>

          <GenerationSubmitBar
            isGenerating={isGenerating}
            disabledReason={disabledReason}
            error={rootError}
            errorId={rootErrorId}
            idleLabel={result ? t(formCopy.generateNew) : t(formCopy.generate)}
            busyLabel={t(formCopy.generating)}
            summary={estimateSummary}
            icon={Compass}
          />
        </form>
      </GenerationSettingsCollapse>

      <ReplacePreviewDialog
        replaced={playlistRun.pendingReplacement}
        onConfirm={playlistRun.confirmReplacement}
        onCancel={playlistRun.cancelReplacement}
      />
    </PageContainer>
  )
}

function SelectedSeed({
  imageUrl,
  title,
  subtitle,
  explicit,
  action,
  imageRounded,
  removeLabel,
  onRemove,
}: Readonly<{
  imageUrl?: string | null
  title: string
  subtitle?: string
  explicit?: boolean
  action?: ReactNode
  imageRounded?: boolean
  removeLabel: string
  onRemove: () => void
}>) {
  return (
    <div className="flex items-center gap-3 rounded-card border border-accent-line bg-accent-soft px-3 py-2.5">
      {imageUrl ? (
        <SpotifyArtwork
          src={imageUrl}
          shape={imageRounded ? 'circle' : 'square'}
          className="size-11"
        />
      ) : (
        <span
          className={cn(
            'flex size-11 shrink-0 items-center justify-center bg-charcoal-700 text-sm text-cream-200',
            imageRounded ? 'rounded-full' : 'rounded-control',
          )}
        >
          {title.slice(0, 1)}
        </span>
      )}
      <div className="min-w-0 flex-1">
        <TrackTitle
          name={title}
          explicit={explicit}
          className="text-sm font-medium text-cream-50"
        />
        {subtitle ? (
          <p className="truncate text-xs text-cream-400" title={subtitle}>
            {subtitle}
          </p>
        ) : null}
      </div>
      {action}
      <button
        type="button"
        onClick={onRemove}
        className={cn(
          'rounded-control p-1.5 text-cream-300 transition-colors hover:bg-hover hover:text-cream-50',
          focusRing,
        )}
        aria-label={removeLabel}
      >
        <X aria-hidden className="size-4" />
      </button>
    </div>
  )
}
