import { useState, type CSSProperties, type ReactNode } from 'react'
import { cn } from '@/lib/utils'

export type StackSeed = Readonly<{
  id: string
  name: string
  imageUrl?: string | null
  icon?: ReactNode
}>

type SeedStackProps = Readonly<{
  seeds: readonly StackSeed[]
  label: string
  size?: number
  max?: number
  ringClassName?: string
  className?: string
}>

export function SeedStack({
  seeds,
  label,
  size = 40,
  max = 5,
  ringClassName = 'ring-canvas',
  className,
}: SeedStackProps) {
  const visible = seeds.slice(0, max)
  const overflow = seeds.length - visible.length
  const disc = cn(
    'relative flex shrink-0 items-center justify-center overflow-hidden rounded-full ring-3',
    ringClassName,
  )
  const discStyle = (index: number): CSSProperties => ({
    width: size,
    height: size,
    marginLeft: index === 0 ? 0 : -size * 0.3,
  })

  return (
    <div role="img" aria-label={label} className={cn('inline-flex items-center', className)}>
      {visible.map((seed, index) => (
        <SeedDisc
          key={seed.id}
          seed={seed}
          className={cn(disc, 'bg-selected-strong')}
          style={discStyle(index)}
          initialSize={size * 0.4}
        />
      ))}
      {overflow > 0 ? (
        <span
          aria-hidden
          className={cn(disc, 'bg-raised font-semibold tabular-nums text-ink-secondary')}
          style={{ ...discStyle(visible.length), fontSize: size * 0.32 }}
        >
          +{overflow}
        </span>
      ) : null}
    </div>
  )
}

function SeedDisc({
  seed,
  className,
  style,
  initialSize,
}: Readonly<{
  seed: StackSeed
  className: string
  style: CSSProperties
  initialSize: number
}>) {
  const [failedUrl, setFailedUrl] = useState<string | null>(null)
  const imageUrl = seed.imageUrl && seed.imageUrl !== failedUrl ? seed.imageUrl : null

  return (
    <span aria-hidden className={className} style={style}>
      {imageUrl ? (
        <img
          src={imageUrl}
          alt=""
          loading="lazy"
          onError={() => setFailedUrl(imageUrl)}
          className="size-full object-cover"
        />
      ) : seed.icon ? (
        seed.icon
      ) : (
        <span
          className="font-display font-semibold text-ink-secondary"
          style={{ fontSize: initialSize }}
        >
          {seed.name.trim().slice(0, 1).toUpperCase()}
        </span>
      )}
    </span>
  )
}
