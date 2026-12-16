import {
  melofuseIsotypeCuts,
  type MelofuseIsotypeCut,
} from '@/components/brand/melofuse-isotype'
import { cn } from '@/lib/utils'

type MelofuseMarkProps = Readonly<{
  cut: MelofuseIsotypeCut
  className?: string
  title?: string
  decorative?: boolean
}>

export function MelofuseMark({
  cut,
  className,
  title = 'Melofuse',
  decorative = false,
}: MelofuseMarkProps) {
  const { width, height, path } = melofuseIsotypeCuts[cut]

  return (
    <svg
      viewBox={`0 0 ${width} ${height}`}
      role={decorative ? undefined : 'img'}
      aria-label={decorative ? undefined : title}
      aria-hidden={decorative || undefined}
      focusable="false"
      style={{ aspectRatio: `${width} / ${height}` }}
      className={cn('h-9 w-auto shrink-0 text-accent', className)}
    >
      <path d={path} fill="currentColor" />
    </svg>
  )
}

type MelofuseLogoProps = Readonly<{
  className?: string
  wordmarkClassName?: string
  decorative?: boolean
}>

export function MelofuseLogo({
  className,
  wordmarkClassName,
  decorative = false,
}: MelofuseLogoProps) {
  return (
    <span
      aria-hidden={decorative || undefined}
      className={cn(
        'inline-flex shrink-0 items-center gap-[0.44em] font-display text-[1.3125rem] font-bold leading-none tracking-[-0.02em] text-ink',
        className,
      )}
    >
      <MelofuseMark cut="small" decorative className="h-[1.12em]" />
      <span className={wordmarkClassName}>Melofuse</span>
    </span>
  )
}
