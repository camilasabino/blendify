import { melofuseIsotypeCuts } from '@/components/brand/melofuse-isotype'
import { cn } from '@/lib/utils'

const OUTER_RADIUS = 99
const GROOVE_OUTER_RADIUS = 94
const GROOVE_INNER_RADIUS = 36
const LABEL_RADIUS = 31
const BAND_GAP = 3.5
const LABEL_MARK = melofuseIsotypeCuts.master
const LABEL_MARK_WIDTH = 36
const LABEL_MARK_OFFSET_X = 0.6
const LABEL_MARK_OFFSET_Y = -0.4
const SPINDLE_RADIUS = 8

type RecordLabel = 'brand' | 'spindle' | 'plain'

type RecordDiscProps = Readonly<{
  bands: readonly string[]
  ringStep?: number
  ringWidth?: number
  label?: RecordLabel
  className?: string
}>

function ringRadii(start: number, end: number, step: number): number[] {
  const radii: number[] = []
  for (let radius = start; radius <= end; radius += step) {
    radii.push(radius)
  }
  return radii
}

export function RecordDisc({
  bands,
  ringStep = 3.2,
  ringWidth = 0.8,
  label = 'plain',
  className,
}: RecordDiscProps) {
  const grooveSpan = GROOVE_OUTER_RADIUS - GROOVE_INNER_RADIUS
  const bandWidth = (grooveSpan - BAND_GAP * (bands.length - 1)) / bands.length

  return (
    <svg
      viewBox="0 0 200 200"
      aria-hidden
      focusable="false"
      className={cn('block', className)}
    >
      <circle
        cx={100}
        cy={100}
        r={OUTER_RADIUS}
        className="fill-canvas stroke-line-strong"
        strokeWidth={1}
      />
      {bands.map((tint, index) => {
        const start = GROOVE_INNER_RADIUS + index * (bandWidth + BAND_GAP)
        return (
          <g key={`${tint}-${index}`} fill="none" stroke={tint} strokeWidth={ringWidth}>
            {ringRadii(start, start + bandWidth, ringStep).map((radius) => (
              <circle
                key={radius}
                cx={100}
                cy={100}
                r={radius}
                strokeOpacity={0.62}
              />
            ))}
          </g>
        )
      })}
      <circle cx={100} cy={100} r={LABEL_RADIUS} className="fill-accent" />
      {label === 'brand' ? (
        <g
          transform={`translate(${100 + LABEL_MARK_OFFSET_X} ${100 + LABEL_MARK_OFFSET_Y}) scale(${LABEL_MARK_WIDTH / LABEL_MARK.width}) translate(${-LABEL_MARK.width / 2} ${-LABEL_MARK.height / 2})`}
        >
          <path d={LABEL_MARK.path} className="fill-charcoal-950" />
        </g>
      ) : null}
      {label === 'spindle' ? (
        <circle cx={100} cy={100} r={SPINDLE_RADIUS} className="fill-charcoal-950" />
      ) : null}
    </svg>
  )
}
