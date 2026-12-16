import { RecordDisc } from '@/components/brand/record-disc'
import { EDITORIAL_MIX } from '@/components/brand/editorial-music'
import { useT } from '@/i18n/use-t'
import { cn } from '@/lib/utils'

const LANE_OFFSET_CLASS = ['ml-0', 'ml-[6%]', 'ml-[12%]'] as const

export function LandingHeroArt() {
  const t = useT()
  const { seeds, tracks } = EDITORIAL_MIX

  return (
    <figure className="m-0 w-full max-w-136 space-y-4">
      <div aria-hidden className="relative grid w-full">
        <div className="col-start-1 row-start-1 aspect-[1/1.12] w-full self-start sm:aspect-square" />
        <RecordDisc
          bands={tracks.map((track) => seeds[track.seed].tint)}
          ringStep={4.2}
          label="brand"
          lineArt
          spinning
          className="absolute -right-[40%] top-0 w-full"
        />
        <ol className="z-10 col-start-1 row-start-1 m-0 flex w-[80%] list-none flex-col gap-2 self-end p-0 sm:w-[70%]">
          {tracks.map((track) => {
            const seed = seeds[track.seed]
            return (
              <li
                key={track.title}
                className={cn(
                  'group flex w-[88%] sm:w-[86%]',
                  LANE_OFFSET_CLASS[track.seed],
                )}
              >
                <div className="flex w-full min-w-0 items-center gap-3 rounded-card border border-divider bg-panel px-3.5 py-2.5 shadow-panel transition-[translate,background-color] duration-(--duration-slow) ease-standard group-hover:bg-raised motion-safe:group-hover:translate-x-1.5">
                  <span
                    className="h-7 w-0.75 shrink-0 rounded-full"
                    style={{ backgroundColor: seed.tint }}
                  />
                  <span className="min-w-0 leading-tight">
                    <span className="block type-control font-semibold text-ink">
                      {track.title}
                    </span>
                    <span className="block text-caption text-ink-secondary">
                      {seed.name}
                    </span>
                  </span>
                </div>
              </li>
            )
          })}
        </ol>
      </div>
      <figcaption className="text-caption text-ink-muted">
        {t('landing.exampleNote')}
      </figcaption>
    </figure>
  )
}
