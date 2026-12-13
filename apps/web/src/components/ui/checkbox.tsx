import type { ComponentProps } from 'react'
import { Check } from 'lucide-react'
import { cn, focusRing } from '@/lib/utils'

export type CheckboxProps = Omit<ComponentProps<'input'>, 'type'>

export function Checkbox({ className, ...props }: Readonly<CheckboxProps>) {
  return (
    <span className={cn('relative inline-flex size-5 shrink-0', className)}>
      <input
        type="checkbox"
        className={cn(
          'peer size-5 cursor-pointer appearance-none rounded-md border-[1.5px] border-control bg-field transition-colors duration-150 hover:border-control-hover',
          'checked:border-accent checked:bg-accent checked:hover:border-accent-hover checked:hover:bg-accent-hover',
          'disabled:cursor-not-allowed disabled:opacity-50',
          focusRing,
        )}
        {...props}
      />
      <Check
        aria-hidden
        strokeWidth={3}
        className="pointer-events-none absolute inset-0 m-auto size-3.5 text-on-accent opacity-0 peer-checked:opacity-100"
      />
    </span>
  )
}
