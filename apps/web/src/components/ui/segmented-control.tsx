import { useId, type ReactNode } from 'react'
import {
  segmentGroupClass,
  segmentOptionClass,
  type SegmentSize,
} from '@/components/ui/segment-styles'
import { cn, focusWithinRing } from '@/lib/utils'

type SegmentedOption<T extends string> = Readonly<{
  value: T
  label: ReactNode
}>

type SegmentedControlProps<T extends string> = Readonly<{
  options: SegmentedOption<T>[]
  value: T
  onChange: (value: T) => void
  label: string
  className?: string
  size?: SegmentSize
  layout?: 'inline' | 'grid' | 'fill'
  labelVisible?: boolean
}>

export function SegmentedControl<T extends string>({
  options,
  value,
  onChange,
  label,
  className,
  size = 'md',
  layout = 'inline',
  labelVisible = false,
}: SegmentedControlProps<T>) {
  const name = useId()

  return (
    <fieldset className={cn('min-w-0', className)}>
      <legend className={cn(labelVisible ? 'type-label mb-2 text-ink' : 'sr-only')}>
        {label}
      </legend>
      <div
        className={cn(
          segmentGroupClass,
          layout === 'inline' && 'inline-flex items-center gap-0.5 rounded-full',
          layout === 'grid' && 'grid grid-cols-2 gap-0.5 rounded-card',
          layout === 'fill' &&
            'grid w-full auto-cols-fr grid-flow-col gap-0.5 rounded-card',
        )}
      >
        {options.map((option) => {
          const selected = option.value === value
          return (
            <label
              key={option.value}
              className={cn(
                'cursor-pointer',
                segmentOptionClass(selected, size),
                layout === 'inline' ? 'rounded-full' : 'rounded-[0.6875rem]',
                layout === 'fill' && 'px-1 text-[0.8125rem] min-[420px]:px-1.5 min-[420px]:text-sm sm:px-4 sm:text-base',
                focusWithinRing,
                'has-[:disabled]:cursor-not-allowed has-[:disabled]:opacity-50',
              )}
            >
              <input
                type="radio"
                name={name}
                value={option.value}
                checked={selected}
                onChange={() => onChange(option.value)}
                className="sr-only"
              />
              {option.label}
            </label>
          )
        })}
      </div>
    </fieldset>
  )
}
