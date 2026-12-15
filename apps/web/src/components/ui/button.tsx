import { cva, type VariantProps } from 'class-variance-authority'
import type { ComponentProps } from 'react'
import { Spinner } from '@/components/ui/spinner'
import { cn } from '@/lib/utils'

export const buttonVariants = cva(
  'inline-flex shrink-0 cursor-pointer items-center justify-center gap-2 whitespace-nowrap rounded-full border border-transparent font-semibold leading-none transition-[background-color,border-color,color,box-shadow,transform] duration-150 ease-standard focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-focus disabled:pointer-events-none active:scale-[0.98] motion-reduce:active:scale-100',
  {
    variants: {
      variant: {
        default:
          'bg-accent text-on-accent shadow-accent hover:bg-accent-hover disabled:bg-disabled disabled:text-ink-muted disabled:shadow-none',
        secondary:
          'border-divider bg-hover text-ink hover:bg-hover-strong disabled:opacity-50',
        outline:
          'border-control text-ink hover:border-control-hover hover:bg-hover disabled:opacity-50',
        ghost:
          'text-ink-secondary hover:bg-hover hover:text-ink disabled:opacity-50',
        danger:
          'border-danger-line text-danger hover:border-danger hover:bg-danger-soft disabled:opacity-50',
      },
      size: {
        default: 'h-11 px-5 type-control',
        sm: 'h-9 px-3.5 text-sm',
        lg: 'h-13 px-6.5 text-base',
        icon: 'size-10',
      },
    },
    defaultVariants: {
      variant: 'default',
      size: 'default',
    },
  },
)

export type ButtonProps = ComponentProps<'button'> &
  VariantProps<typeof buttonVariants> & {
    loading?: boolean
  }

export function Button({
  className,
  variant,
  size,
  type = 'button',
  loading = false,
  disabled,
  children,
  ...props
}: ButtonProps) {
  return (
    <button
      type={type}
      disabled={disabled || loading}
      className={cn(buttonVariants({ variant, size }), className)}
      {...props}
    >
      {loading ? <Spinner size="sm" className="text-current" /> : null}
      {children}
    </button>
  )
}
