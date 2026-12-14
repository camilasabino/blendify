import type { ReactNode } from 'react'
import { cn } from '@/lib/utils'

type PreviewStageProps = Readonly<{
  identity: ReactNode
  actions?: ReactNode
  music?: ReactNode
  className?: string
}>

export function PreviewStage({
  identity,
  actions,
  music,
  className,
}: PreviewStageProps) {
  return (
    <div className={cn('@container', className)}>
      <div className="grid gap-8 @min-[52rem]:grid-cols-[minmax(0,1fr)_21.5rem] @min-[52rem]:items-start">
        <div className="min-w-0 space-y-5 @min-[52rem]:col-start-1 @min-[52rem]:row-start-1">
          {identity}
        </div>
        {actions ? (
          <aside className="min-w-0 space-y-4 @min-[52rem]:sticky @min-[52rem]:top-24 @min-[52rem]:col-start-2 @min-[52rem]:row-span-2 @min-[52rem]:row-start-1">
            {actions}
          </aside>
        ) : null}
        {music ? (
          <div className="min-w-0 space-y-6 @min-[52rem]:col-start-1 @min-[52rem]:row-start-2">
            {music}
          </div>
        ) : null}
      </div>
    </div>
  )
}
