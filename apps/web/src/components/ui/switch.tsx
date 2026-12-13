import type { ButtonHTMLAttributes } from 'react'
import { cn, focusRing } from '@/lib/utils'

export type SwitchProps = Omit<
  ButtonHTMLAttributes<HTMLButtonElement>,
  'onChange'
> & {
  checked: boolean
  onCheckedChange: (checked: boolean) => void
}

const trackClass =
  'relative inline-flex h-7 w-11.5 shrink-0 items-center rounded-full border transition-colors duration-150'

function trackToneClass(checked: boolean) {
  return checked
    ? 'border-accent bg-accent'
    : 'border-control bg-track hover:border-control-hover'
}

export function SwitchIndicator({
  checked,
  className,
}: Readonly<{ checked: boolean; className?: string }>) {
  return (
    <span
      aria-hidden
      className={cn(trackClass, trackToneClass(checked), className)}
    >
      <span
        className={cn(
          'pointer-events-none block size-5.5 rounded-full shadow-segment transition-[translate,background-color] duration-200 ease-standard',
          checked ? 'translate-x-5 bg-on-accent' : 'translate-x-0.5 bg-ink-secondary',
        )}
      />
    </span>
  )
}

export function Switch({
  checked,
  onCheckedChange,
  className,
  disabled,
  id,
  ...props
}: SwitchProps) {
  return (
    <button
      id={id}
      type="button"
      role="switch"
      aria-checked={checked}
      disabled={disabled}
      onClick={() => onCheckedChange(!checked)}
      className={cn(
        trackClass,
        'cursor-pointer',
        focusRing,
        'disabled:cursor-not-allowed disabled:opacity-50',
        trackToneClass(checked),
        className,
      )}
      {...props}
    >
      <span
        className={cn(
          'pointer-events-none block size-5.5 rounded-full shadow-segment transition-[translate,background-color] duration-200 ease-standard',
          checked ? 'translate-x-5 bg-on-accent' : 'translate-x-0.5 bg-ink-secondary',
        )}
      />
    </button>
  )
}
