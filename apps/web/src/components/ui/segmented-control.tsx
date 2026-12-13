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
  layout?: 'inline' | 'grid'
}>

export function SegmentedControl<T extends string>({
  options,
  value,
  onChange,
  label,
  className,
  size = 'md',
  layout = 'inline',
}: SegmentedControlProps<T>) {
  const name = useId()

  return (
    <fieldset className={cn('min-w-0', className)}>
      <legend className="sr-only">{label}</legend>
      <div
        className={cn(
          segmentGroupClass,
          layout === 'grid'
            ? 'grid grid-cols-2 gap-0.5 rounded-card'
            : 'inline-flex items-center gap-0.5 rounded-full',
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
                layout === 'grid' ? 'rounded-[0.6875rem]' : 'rounded-full',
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
