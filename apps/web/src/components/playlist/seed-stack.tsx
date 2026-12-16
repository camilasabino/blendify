import { useState, type CSSProperties, type ReactNode } from 'react'
import { SpotifyArtwork } from '@/components/brand/spotify-artwork'
import { cn } from '@/lib/utils'

export type StackSeed = Readonly<{
  id: string
  name: string
  imageUrl?: string | null
  artwork?: 'album'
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
  const tile =
    'relative flex shrink-0 items-center justify-center overflow-hidden rounded-[4px]'
  const discStyle = (index: number): CSSProperties => {
    const overlaps = index > 0 && visible[index]?.artwork !== 'album'
    return {
      width: size,
      height: size,
      marginLeft: overlaps ? -size * 0.3 : 0,
    }
  }

  return (
    <div role="img" aria-label={label} className={cn('inline-flex items-center', className)}>
      {visible.map((seed, index) => (
        <SeedDisc
          key={seed.id}
          seed={seed}
          className={cn(seed.artwork === 'album' ? tile : disc, 'bg-selected-strong')}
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
      <SeedVisual
        seed={seed}
        imageUrl={imageUrl}
        initialSize={initialSize}
        onError={() => setFailedUrl(imageUrl)}
      />
    </span>
  )
}

function SeedVisual({
  seed,
  imageUrl,
  initialSize,
  onError,
}: Readonly<{
  seed: StackSeed
  imageUrl: string | null
  initialSize: number
  onError: () => void
}>) {
  if (imageUrl && seed.artwork === 'album') {
    return (
      <SpotifyArtwork
        src={imageUrl}
        loading="lazy"
        onError={onError}
        className="size-full lg:rounded-[4px]"
      />
    )
  }
  if (imageUrl) {
    return (
      <img
        src={imageUrl}
        alt=""
        loading="lazy"
        onError={onError}
        className="size-full object-cover"
      />
    )
  }
  if (seed.icon) {
    return seed.icon
  }
  return (
    <span
      className="font-display font-semibold text-ink-secondary"
      style={{ fontSize: initialSize }}
    >
      {seed.name.trim().slice(0, 1).toUpperCase()}
    </span>
  )
}
