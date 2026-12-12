import { SpotifyLogo } from '@/components/brand/spotify-mark'
import { cn } from '@/lib/utils'

type SpotifyAttributionProps = Readonly<{
  label: string
  className?: string
}>

export function SpotifyAttribution({
  label,
  className,
}: SpotifyAttributionProps) {
  return (
    <p
      className={cn(
        'flex flex-wrap items-center gap-x-2.5 gap-y-1 text-xs text-cream-400',
        className,
      )}
    >
      <span>{label}</span>
      <SpotifyLogo />
    </p>
  )
}
