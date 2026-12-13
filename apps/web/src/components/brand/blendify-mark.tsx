import { cn } from '@/lib/utils'

const MARK_ROWS = [27, 33, 23.5, 35, 30] as const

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
      viewBox="0 0 48 48"
      role={decorative ? undefined : 'img'}
      aria-label={decorative ? undefined : title}
      aria-hidden={decorative || undefined}
      focusable="false"
      className={cn('size-9 shrink-0 text-accent', className)}
    >
      {MARK_ROWS.map((width, row) => (
        <rect
          key={row}
          x={7}
          y={5 + row * 8}
          width={width}
          height={6}
          rx={3}
          fill="currentColor"
        />
      ))}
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
