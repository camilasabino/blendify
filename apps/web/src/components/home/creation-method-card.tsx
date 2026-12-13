import { ArrowRight, ArrowUp } from 'lucide-react'
import { Link } from 'react-router-dom'
import {
  SAMPLE_COVER_ART,
  SAMPLE_TRACKS,
} from '@/components/sample/sample-music'
import { useT } from '@/i18n/use-t'
import {
  creationMethodLimit,
  type CreationMethod,
  type CreationMethodId,
} from '@/lib/creation-methods'
import { cn, focusRing } from '@/lib/utils'

const COVER_STACK = [
  SAMPLE_COVER_ART.harbour,
  SAMPLE_COVER_ART.static,
  SAMPLE_COVER_ART.engine,
] as const

const DISCOVER_ROWS = [
  { cover: SAMPLE_COVER_ART.cartography, track: SAMPLE_TRACKS[1] },
  { cover: SAMPLE_COVER_ART.tin, track: SAMPLE_TRACKS[3] },
] as const

function MethodVisual({ id }: Readonly<{ id: CreationMethodId }>) {
  const t = useT()

  if (id === 'mix') {
    return (
      <span className="inline-flex items-center">
        {COVER_STACK.map((cover, index) => (
          <img
            key={cover}
            src={cover}
            alt=""
            width={52}
            height={52}
            className={cn(
              'size-13 rounded-art object-cover ring-3 ring-panel',
              index > 0 && '-ml-4',
            )}
          />
        ))}
      </span>
    )
  }

  if (id === 'discover') {
    return (
      <span className="flex w-full max-w-60 flex-col rounded-card border border-divider bg-card">
        {DISCOVER_ROWS.map(({ cover, track }) => (
          <span
            key={track.id}
            className="flex items-center gap-2.5 border-b border-row-line px-2.5 py-1 last:border-b-0"
          >
            <img src={cover} alt="" width={24} height={24} className="size-6 shrink-0 rounded-art object-cover" />
            <span className="min-w-0 leading-tight">
              <span className="block truncate text-caption font-semibold text-ink">{track.name}</span>
              <span className="block truncate text-caption text-ink-secondary">{track.artistName}</span>
            </span>
          </span>
        ))}
      </span>
    )
  }

  return (
    <span className="flex w-full max-w-72 items-center gap-3 rounded-control border border-control bg-field py-2 pl-4 pr-2 text-control text-ink-secondary">
      <span className="min-w-0 flex-1 truncate">{t('home.aiExample').replace(/[“”]/g, '')}</span>
      <span className="inline-flex size-8 shrink-0 items-center justify-center rounded-full bg-selected text-ink">
        <ArrowUp aria-hidden className="size-4" />
      </span>
    </span>
  )
}

const cardClass =
  'group relative flex h-full min-h-52 flex-col rounded-panel border border-divider bg-panel p-5 shadow-panel transition-colors duration-150 sm:p-6'

type CreationMethodCardProps = Readonly<{
  method: CreationMethod
  interactive: boolean
}>

export function CreationMethodCard({ method, interactive }: CreationMethodCardProps) {
  const t = useT()
  const limit = creationMethodLimit(method.id, t)

  const content = (
    <>
      <span aria-hidden className="flex h-17 items-center">
        <MethodVisual id={method.id} />
      </span>
      {interactive ? (
        <ArrowRight
          aria-hidden
          className="absolute right-5 top-5 size-5 text-ink-muted transition-[color,translate] duration-150 group-hover:translate-x-0.5 group-hover:text-ink sm:right-6 sm:top-6 motion-reduce:transition-none"
        />
      ) : null}
      <span className="block space-y-2 pt-8">
        <span className="type-title block text-ink">{t(method.labelKey)}</span>
        <span className="block text-ink-secondary">{t(method.descriptionKey)}</span>
        {limit ? (
          <span className="type-caption block text-ink-muted">{limit}</span>
        ) : null}
      </span>
    </>
  )

  if (!interactive) {
    return (
      <div className={cardClass}>
        {content}
      </div>
    )
  }

  return (
    <Link
      to={method.to}
      className={cn(cardClass, 'hover:border-line-strong hover:bg-raised', focusRing)}
    >
      {content}
    </Link>
  )
}
