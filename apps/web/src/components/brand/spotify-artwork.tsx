import { cn } from '@/lib/utils'

type SpotifyArtworkProps = Readonly<{
  src: string
  shape?: 'square' | 'circle'
  className?: string
  loading?: 'lazy' | 'eager'
  onError?: () => void
}>

export function SpotifyArtwork({
  src,
  shape = 'square',
  className,
  loading,
  onError,
}: SpotifyArtworkProps) {
  return (
    <img
      src={src}
      alt=""
      loading={loading}
      onError={onError}
      className={cn(
        'aspect-square shrink-0',
        shape === 'circle'
          ? 'rounded-full object-cover'
          : 'rounded-[4px] object-contain lg:rounded-[8px]',
        className,
      )}
    />
  )
}
