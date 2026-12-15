import { cn } from '@/lib/utils'

export type SegmentSize = 'sm' | 'md'

export const segmentGroupClass = 'max-w-full border border-divider bg-field p-[3px]'

export function segmentOptionClass(selected: boolean, size: SegmentSize = 'md') {
  return cn(
    'flex items-center justify-center text-center transition-colors duration-150',
    size === 'sm' ? 'min-h-8 px-3 text-sm' : 'min-h-9.5 px-4 type-control',
    selected
      ? 'bg-selected-strong font-semibold text-ink shadow-segment ring-1 ring-inset ring-control'
      : 'font-medium text-ink-secondary hover:text-ink',
  )
}
