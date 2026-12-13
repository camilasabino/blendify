import type { ComponentProps } from 'react'
import { cn, fieldFocus } from '@/lib/utils'

export type InputProps = ComponentProps<'input'>

export function Input({ className, type = 'text', ...props }: Readonly<InputProps>) {
  return (
    <input
      type={type}
      className={cn(
        'flex h-11 w-full min-w-0 rounded-control border border-control bg-field px-3.5 text-base text-ink placeholder:text-ink-muted transition-[border-color,box-shadow] duration-150 hover:border-control-hover',
        fieldFocus,
        'disabled:cursor-not-allowed disabled:opacity-50 disabled:hover:border-control',
        className,
      )}
      {...props}
    />
  )
}
