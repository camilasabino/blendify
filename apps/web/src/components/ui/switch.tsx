import type { ButtonHTMLAttributes } from 'react'
import { cn, focusRing } from '@/lib/utils'

export type SwitchProps = Omit<
  ButtonHTMLAttributes<HTMLButtonElement>,
  'onChange'
> & {
  checked: boolean
  onCheckedChange: (checked: boolean) => void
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
        'relative inline-flex h-7 w-11.5 shrink-0 cursor-pointer items-center rounded-full border transition-colors duration-150',
        focusRing,
        'disabled:cursor-not-allowed disabled:opacity-50',
        checked
          ? 'border-accent bg-accent'
          : 'border-control bg-track hover:border-control-hover',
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
