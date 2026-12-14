import { RecordDisc } from '@/components/brand/record-disc'
import {
  EDITORIAL_DISCOVER,
  EDITORIAL_MIX,
} from '@/components/brand/editorial-music'
import { useT } from '@/i18n/use-t'
import type { CreationMethodId } from '@/lib/creation-methods'

const MIX_ROW_HEIGHT = 28
const MIX_ROW_GAP = 10
const MIX_HEIGHT = MIX_ROW_HEIGHT * 3 + MIX_ROW_GAP * 2
const MIX_CENTER = MIX_HEIGHT / 2
const MIX_ROW_CENTERS = [0, 1, 2].map(
  (row) => row * (MIX_ROW_HEIGHT + MIX_ROW_GAP) + MIX_ROW_HEIGHT / 2,
)
const MIX_MERGE_START = 6
const MIX_MERGE_END = 44
const MIX_BAR_PERIOD = 39
const MIX_BAR_LENGTH = 7
const MIX_BAR_WIDTH = 6

const DISCOVER_RING_CENTER_X = 58
const DISCOVER_RINGS = [34, 62, 90, 118, 146] as const
const DISCOVER_RELATED_PLACEMENT = [
  { x: 38, y: -34 },
  { x: 49, y: 30 },
  { x: 60, y: -22 },
] as const

function MixArt() {
  const { seeds } = EDITORIAL_MIX

  return (
    <div className="flex items-center">
      <ul className="m-0 flex shrink-0 list-none flex-col p-0" style={{ gap: MIX_ROW_GAP }}>
        {seeds.map((seed) => (
          <li
            key={seed.name}
            className="flex items-center gap-2 whitespace-nowrap font-display text-base font-semibold leading-none text-ink"
            style={{ height: MIX_ROW_HEIGHT }}
          >
            <span
              className="h-4 w-0.75 shrink-0 rounded-full"
              style={{ backgroundColor: seed.tint }}
            />
            {seed.name}
          </li>
        ))}
      </ul>
      <svg
        viewBox={`0 0 100 ${MIX_HEIGHT}`}
        preserveAspectRatio="none"
        focusable="false"
        className="ml-3 min-w-6 flex-1"
        style={{ height: MIX_HEIGHT }}
      >
        <g fill="none" strokeLinecap="round">
          {seeds.map((seed, index) => {
            const y = MIX_ROW_CENTERS[index]
            return (
              <path
                key={seed.name}
                d={`M0 ${y} H${MIX_MERGE_START} C${(MIX_MERGE_START + MIX_MERGE_END) / 2} ${y} ${(MIX_MERGE_START + MIX_MERGE_END) / 2} ${MIX_CENTER} ${MIX_MERGE_END} ${MIX_CENTER}`}
                stroke={seed.tint}
                strokeOpacity={0.55}
                strokeWidth={1.5}
                vectorEffect="non-scaling-stroke"
              />
            )
          })}
          {seeds.map((seed, index) => (
            <path
              key={`bars-${seed.name}`}
              d={`M${MIX_MERGE_END} ${MIX_CENTER} H100`}
              stroke={seed.tint}
              strokeWidth={MIX_BAR_WIDTH}
              strokeDasharray={`${MIX_BAR_LENGTH} ${MIX_BAR_PERIOD - MIX_BAR_LENGTH}`}
              strokeDashoffset={-(index * (MIX_BAR_PERIOD / 3))}
              vectorEffect="non-scaling-stroke"
            />
          ))}
        </g>
      </svg>
      <RecordDisc
        bands={seeds.map((seed) => seed.tint)}
        ringStep={4.4}
        ringWidth={1.4}
        label="spindle"
        className="size-12 shrink-0"
      />
    </div>
  )
}

function DiscoverArt() {
  const { origin, related } = EDITORIAL_DISCOVER

  return (
    <div className="@container relative h-36 overflow-hidden">
      <svg
        aria-hidden
        focusable="false"
        className="absolute inset-0 size-full"
      >
        <g fill="none" className="stroke-ink">
          {DISCOVER_RINGS.map((radius, index) => (
            <circle
              key={radius}
              cx={DISCOVER_RING_CENTER_X}
              cy="50%"
              r={radius}
              strokeWidth={1}
              strokeOpacity={0.2 - index * 0.032}
            />
          ))}
        </g>
      </svg>
      <span
        className="absolute top-1/2 inline-flex h-10 -translate-y-1/2 items-center rounded-full border border-seed-line bg-panel px-4 font-display text-base font-semibold whitespace-nowrap text-ink"
      >
        <span className="absolute inset-0 rounded-full bg-accent-soft" />
        <span className="relative">{origin}</span>
      </span>
      {related.map((artist, index) => {
        const { x, y } = DISCOVER_RELATED_PLACEMENT[index]
        return (
          <span
            key={artist.name}
            className="absolute flex items-center gap-2 whitespace-nowrap text-control text-ink"
            style={{ left: `${x}cqw`, top: `calc(50% + ${y}px)`, translate: '0 -50%' }}
          >
            <span
              className="size-2 shrink-0 rounded-full"
              style={{ backgroundColor: artist.tint }}
            />
            {artist.name}
          </span>
        )
      })}
    </div>
  )
}

function AiArt() {
  const t = useT()

  return (
    <div className="flex flex-col items-start gap-2">
      <p className="m-0 rounded-[1.125rem_1.125rem_1.125rem_0.25rem] border border-divider bg-hover px-4 py-3 font-display text-base leading-snug font-medium text-ink">
        {t('home.aiExample')}
      </p>
      <p className="m-0 inline-flex items-center rounded-full border border-seed-line bg-accent-soft px-3.5 py-1.5 text-label text-ink">
        {t('home.aiExampleIntent')}
      </p>
    </div>
  )
}

export function CreationMethodArt({ id }: Readonly<{ id: CreationMethodId }>) {
  if (id === 'mix') {
    return <MixArt />
  }

  if (id === 'discover') {
    return <DiscoverArt />
  }

  return <AiArt />
}
