import { Search, X } from 'lucide-react'
import { Input } from '@/components/ui/input'
import { Spinner } from '@/components/ui/spinner'
import { cn, focusRing } from '@/lib/utils'

type SearchFieldProps = Readonly<{
  value: string
  onChange: (value: string) => void
  placeholder: string
  clearLabel?: string
  loading?: boolean
  className?: string
  inputClassName?: string
  'aria-label'?: string
  'aria-describedby'?: string
  'aria-invalid'?: boolean
}>

export function SearchField({
  value,
  onChange,
  placeholder,
  clearLabel,
  loading,
  className,
  inputClassName,
  'aria-label': ariaLabel,
  'aria-describedby': ariaDescribedBy,
  'aria-invalid': ariaInvalid,
}: SearchFieldProps) {
  return (
    <div className={cn('relative min-w-0', className)}>
      <Search
        aria-hidden
        className="pointer-events-none absolute left-3.5 top-1/2 size-[1.125rem] -translate-y-1/2 text-ink-muted"
      />
      <Input
        value={value}
        onChange={(e) => onChange(e.target.value)}
        placeholder={placeholder}
        className={cn(
          'pl-10.5',
          (value || loading) && 'pr-10',
          inputClassName,
        )}
        aria-label={ariaLabel ?? placeholder}
        aria-describedby={ariaDescribedBy}
        aria-invalid={ariaInvalid}
      />
      {loading ? (
        <span className="absolute right-3.5 top-1/2 -translate-y-1/2">
          <Spinner size="sm" />
        </span>
      ) : null}
      {!loading && value && clearLabel ? (
        <button
          type="button"
          onClick={() => onChange('')}
          className={cn(
            'absolute right-1.5 top-1/2 flex size-8 -translate-y-1/2 items-center justify-center rounded-full text-ink-secondary transition-colors hover:bg-hover-strong hover:text-ink',
            focusRing,
          )}
          aria-label={clearLabel}
        >
          <X aria-hidden className="size-4" />
        </button>
      ) : null}
    </div>
  )
}
