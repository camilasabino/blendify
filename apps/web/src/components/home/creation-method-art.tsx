import { useId, type ReactNode } from 'react'
import type { CreationMethodId } from '@/lib/creation-methods'

const ART_W = 300
const ART_H = 144

function equilateralUp(apexX: number, apexY: number, side: number) {
  const height = (side * Math.sqrt(3)) / 2
  const baseY = apexY + height
  const left = apexX - side / 2
  const right = apexX + side / 2

  return `${apexX},${apexY} ${left},${baseY} ${right},${baseY}`
}

const MIX_FIELD = { cx: 68, cy: 82, r: 120 }
const MIX_VOICE = { cx: 184, cy: 44, r: 86 }

const DISCOVER_OUTER = { cx: 150, cy: 72, r: 92 }
const DISCOVER_MIDDLE = { cx: 132, cy: 59, r: 58 }
const DISCOVER_INNER = { cx: 119, cy: 51, r: 32 }

const AI_SHEET = { x: 78, y: 52, width: 148, height: 76 }
const AI_DISC = { cx: 64, cy: 68, r: 56 }
const AI_TRIANGLE = equilateralUp(232, 14, 116)

function clipId(prefix: string, id: string) {
  return `${prefix}${id.replaceAll(':', '')}`
}

function Art({ children }: Readonly<{ children: ReactNode }>) {
  return (
    <svg
      viewBox={`0 0 ${ART_W} ${ART_H}`}
      preserveAspectRatio="xMidYMid meet"
      aria-hidden
      focusable="false"
      className="block h-auto w-full"
    >
      {children}
    </svg>
  )
}

function MixArt() {
  const clip = clipId('mix-', useId())

  return (
    <Art>
      <defs>
        <clipPath id={clip}>
          <circle cx={MIX_VOICE.cx} cy={MIX_VOICE.cy} r={MIX_VOICE.r} />
        </clipPath>
      </defs>
      <circle {...MIX_FIELD} className="fill-ink" />
      <circle {...MIX_VOICE} className="fill-accent" />
      <circle {...MIX_FIELD} className="fill-amber-700" clipPath={`url(#${clip})`} />
    </Art>
  )
}

function DiscoverArt() {
  return (
    <Art>
      <circle {...DISCOVER_OUTER} className="fill-accent" />
      <circle {...DISCOVER_MIDDLE} className="fill-amber-700" />
      <circle {...DISCOVER_INNER} className="fill-ink" />
    </Art>
  )
}

function AiArt() {
  const id = useId()
  const disc = clipId('ai-disc-', id)
  const wedge = clipId('ai-wedge-', id)

  return (
    <Art>
      <defs>
        <clipPath id={disc}>
          <circle cx={AI_DISC.cx} cy={AI_DISC.cy} r={AI_DISC.r} />
        </clipPath>
        <clipPath id={wedge}>
          <polygon points={AI_TRIANGLE} />
        </clipPath>
      </defs>
      <rect {...AI_SHEET} className="fill-ink" />
      <circle {...AI_DISC} className="fill-accent" />
      <polygon points={AI_TRIANGLE} className="fill-accent" />
      <rect {...AI_SHEET} className="fill-amber-700" clipPath={`url(#${disc})`} />
      <rect {...AI_SHEET} className="fill-amber-700" clipPath={`url(#${wedge})`} />
    </Art>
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
