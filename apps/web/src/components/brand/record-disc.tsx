import { cn } from '@/lib/utils'

const OUTER_RADIUS = 99
const GROOVE_OUTER_RADIUS = 94
const GROOVE_INNER_RADIUS = 36
const LABEL_RADIUS = 31
const BAND_GAP = 3.5
const MARK_ROWS = [27, 33, 23.5, 35, 30] as const

type RecordDiscProps = Readonly<{
  bands: readonly string[]
  ringStep?: number
  ringWidth?: number
  showMark?: boolean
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
  showMark = true,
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
      {showMark ? (
        <g transform="translate(100 100) scale(0.78) translate(-24.5 -24)">
          {MARK_ROWS.map((width, row) => (
            <rect
              key={row}
              x={7}
              y={5 + row * 8}
              width={width}
              height={6}
              rx={3}
              className="fill-on-accent"
            />
          ))}
        </g>
      ) : null}
    </svg>
  )
}
