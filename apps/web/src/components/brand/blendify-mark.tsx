import { cn } from '@/lib/utils'

export const blendifyMarkPath =
  'M20.5 10 H74.5 A25 25 0 0 1 74.5 60 H62.5 V18 L20.5 60 Z M20.5 60 H62.5 V102 L94.5 70 A25 25 0 0 1 74.5 110 H20.5 Z'

type BlendifyMarkProps = Readonly<{
  className?: string
  title?: string
  decorative?: boolean
}>

export function BlendifyMark({
  className,
  title = 'Blendify',
  decorative = false,
}: BlendifyMarkProps) {
  return (
    <svg
      viewBox="0 0 120 120"
      role={decorative ? undefined : 'img'}
      aria-label={decorative ? undefined : title}
      aria-hidden={decorative || undefined}
      focusable="false"
      className={cn('size-9 shrink-0 text-accent', className)}
    >
      <path d={blendifyMarkPath} fill="currentColor" />
    </svg>
  )
}

type BlendifyLogoProps = Readonly<{
  className?: string
  wordmarkClassName?: string
  decorative?: boolean
}>

export function BlendifyLogo({
  className,
  wordmarkClassName,
  decorative = false,
}: BlendifyLogoProps) {
  return (
    <span
      aria-hidden={decorative || undefined}
      className={cn(
        'inline-flex shrink-0 items-center gap-[0.48em] font-display text-[1.3125rem] font-bold leading-none tracking-[-0.02em] text-ink',
        className,
      )}
    >
      <BlendifyMark decorative className="size-[1.43em]" />
      <span className={wordmarkClassName}>Blendify</span>
    </span>
  )
}
