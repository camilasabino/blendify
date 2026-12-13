import type { ReactNode } from 'react'
import type { LucideIcon } from 'lucide-react'
import { Link } from 'react-router-dom'
import { Button, buttonVariants } from '@/components/ui/button'
import { cn } from '@/lib/utils'

type EmptyStateProps = Readonly<{
  title: string
  body: string
  action?: { to: string; label: string }
  className?: string
}>

export function EmptyState({ title, body, action, className }: EmptyStateProps) {
  return (
    <div
      className={cn(
        'grid justify-items-center gap-3 rounded-panel border border-dashed border-line-strong px-6 py-16 text-center',
        className,
      )}
    >
      <h2 className="font-display text-xl font-semibold text-ink">{title}</h2>
      <p className="max-w-[46ch] text-pretty text-ink-secondary">{body}</p>
      {action ? (
        <Link to={action.to} className={cn(buttonVariants({ className: 'mt-3' }))}>
          {action.label}
        </Link>
      ) : null}
    </div>
  )
}

type ErrorStateProps = Readonly<{
  message: string
  messageRole?: 'alert'
  retryLabel?: string
  onRetry?: () => void
  className?: string
  children?: ReactNode
}>

export function ErrorState({
  message,
  messageRole,
  retryLabel,
  onRetry,
  className,
  children,
}: ErrorStateProps) {
  return (
    <div
      className={cn(
        'space-y-3 rounded-card border border-danger-line bg-danger-soft p-4',
        className,
      )}
    >
      <p role={messageRole} className="text-sm text-danger">{message}</p>
      {children}
      {onRetry && retryLabel ? (
        <Button size="sm" variant="secondary" onClick={onRetry}>
          {retryLabel}
        </Button>
      ) : null}
    </div>
  )
}

export function FieldError({
  children,
  id,
  role,
  className,
}: Readonly<{
  children: ReactNode
  id?: string
  role?: 'alert'
  className?: string
}>) {
  if (!children) {
    return null
  }
  return (
    <p id={id} role={role} className={cn('text-sm text-danger', className)}>
      {children}
    </p>
  )
}

const statusTones = {
  neutral: 'border-divider bg-card text-ink-secondary',
  accent: 'border-accent-line bg-accent-soft text-accent-fg',
  success: 'border-success-line bg-success-soft text-success',
  warning: 'border-warning-line bg-warning-soft text-warning',
  danger: 'border-danger-line bg-danger-soft text-danger',
} as const

export type StatusTone = keyof typeof statusTones

export function StatusBadge({
  tone = 'neutral',
  icon: Icon,
  children,
  className,
}: Readonly<{
  tone?: StatusTone
  icon?: LucideIcon
  children: ReactNode
  className?: string
}>) {
  return (
    <span
      className={cn(
        'inline-flex shrink-0 items-center gap-1 rounded-full border px-2 py-0.5 text-caption font-semibold leading-tight',
        statusTones[tone],
        className,
      )}
    >
      {Icon ? <Icon aria-hidden className="size-3.5" /> : null}
      {children}
    </span>
  )
}

export { LoadingState } from '@/components/ui/spinner'

