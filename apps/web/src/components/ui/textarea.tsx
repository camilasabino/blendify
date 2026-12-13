import type { ComponentProps } from 'react'
import { cn, fieldFocus } from '@/lib/utils'

export type TextareaProps = ComponentProps<'textarea'>

export function Textarea({ className, ...props }: Readonly<TextareaProps>) {
  return (
    <textarea
      className={cn(
        'flex min-h-25 w-full resize-y rounded-control border border-control bg-field px-3.5 py-3 text-base leading-relaxed text-ink placeholder:text-ink-muted transition-[border-color,box-shadow] duration-150 hover:border-control-hover',
        fieldFocus,
        'disabled:cursor-not-allowed disabled:opacity-50 disabled:hover:border-control',
        className,
      )}
      {...props}
    />
  )
}
