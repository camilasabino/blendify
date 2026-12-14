import { useId } from 'react'
import { CalendarRange, MicVocal } from 'lucide-react'
import {
  SELECTION_FILTER_SUPPORT,
  supportsAnySelectionFilter,
  type PlaylistKind,
  type SelectionFilters,
} from '@blendify/contracts'
import { RegionSelect } from '@/components/genres/region-select'
import { FilterSelect } from '@/components/playlist/filter-select'
import {
  decadeReleaseRange,
  releaseDecades,
  releaseRangeDecade,
  releaseRangeLabel,
} from '@/components/playlist/release-decades'
import { Label } from '@/components/ui/label'
import { Switch } from '@/components/ui/switch'
import type { MessageKey } from '@/i18n/messages'
import { useT } from '@/i18n/use-t'

type ResultFilterFieldsProps = Readonly<{
  kind: PlaylistKind
  filters: SelectionFilters
  onChange: (filters: SelectionFilters) => void
  regionHintKey: MessageKey
}>

export function ResultFilterFields({
  kind,
  filters,
  onChange,
  regionHintKey,
}: ResultFilterFieldsProps) {
  const t = useT()

  if (!supportsAnySelectionFilter(kind)) {
    return null
  }

  const supported = SELECTION_FILTER_SUPPORT[kind]
  const currentYear = new Date().getFullYear()

  return (
    <div className="space-y-4">
      <h3 className="type-label text-ink">{t('create.refineResults')}</h3>
      <div className="grid gap-x-8 gap-y-6 md:grid-cols-2">
        {supported.region ? (
          <RegionSelect
            value={filters.region}
            hintKey={regionHintKey}
            onChange={(region) => onChange({ ...filters, region })}
          />
        ) : null}
        {supported.femaleVocals ? (
          <FilterSelect
            label={t('create.vocals')}
            hint={t('create.vocalsHint')}
            icon={MicVocal}
            value={filters.femaleVocals}
            isActive={filters.femaleVocals}
            onChange={(femaleVocals) => onChange({ ...filters, femaleVocals })}
            options={[
              { id: false, key: 'any', label: t('create.vocalsAny') },
              { id: true, key: 'female', label: t('create.femaleVocals') },
            ]}
          />
        ) : null}
        {supported.releaseRange ? (
          <FilterSelect<number | null>
            label={t('create.decade')}
            hint={t('create.decadeHint')}
            icon={CalendarRange}
            value={releaseRangeDecade(filters.releaseRange, currentYear)}
            isActive={filters.releaseRange !== null}
            onChange={(decade) =>
              onChange({
                ...filters,
                releaseRange:
                  decade === null ? null : decadeReleaseRange(decade, currentYear),
              })
            }
            options={[
              { id: null, key: 'any', label: t('create.decadeAny') },
              ...releaseDecades(currentYear).map((decade) => ({
                id: decade,
                key: String(decade),
                label: releaseRangeLabel(
                  decadeReleaseRange(decade, currentYear),
                  t,
                ),
              })),
            ]}
          />
        ) : null}
        {supported.excludeLive ? (
          <ExcludeLiveToggle
            checked={filters.excludeLive}
            onCheckedChange={(excludeLive) => onChange({ ...filters, excludeLive })}
          />
        ) : null}
      </div>
    </div>
  )
}

function ExcludeLiveToggle({
  checked,
  onCheckedChange,
}: Readonly<{
  checked: boolean
  onCheckedChange: (checked: boolean) => void
}>) {
  const t = useT()
  const id = useId()
  const hintId = `${id}-hint`

  return (
    <div className="flex items-start justify-between gap-4 sm:max-w-xs">
      <div className="min-w-0">
        <Label htmlFor={id}>{t('create.excludeLive')}</Label>
        <p id={hintId} className="mt-1 text-sm text-ink-muted">
          {t('create.excludeLiveHint')}
        </p>
      </div>
      <Switch
        id={id}
        checked={checked}
        onCheckedChange={onCheckedChange}
        aria-describedby={hintId}
      />
    </div>
  )
}
