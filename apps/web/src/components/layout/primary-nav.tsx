import { Link, useLocation } from 'react-router-dom'
import { useT } from '@/i18n/use-t'
import {
  appSectionOf,
  isSectionHome,
  SECTION_HOME_PATH,
  SECTION_LABEL_KEY,
  type AppSection,
} from '@/lib/app-navigation'
import { cn, focusRing } from '@/lib/utils'

type PrimaryNavProps = Readonly<{
  sections: readonly AppSection[]
}>

export function PrimaryNav({ sections }: PrimaryNavProps) {
  const t = useT()
  const { pathname } = useLocation()
  const current = appSectionOf(pathname)

  if (sections.length === 0) {
    return null
  }

  return (
    <nav aria-label={t('nav.main')} className="min-w-0">
      <ul className="m-0 flex list-none items-center gap-0.5 p-0 sm:gap-1">
        {sections.map((section) => {
          const active = section === current
          return (
            <li key={section}>
              <Link
                to={SECTION_HOME_PATH[section]}
                aria-current={
                  active ? (isSectionHome(section, pathname) ? 'page' : 'true') : undefined
                }
                className={cn(
                  'inline-flex h-10 items-center whitespace-nowrap rounded-full px-3.5 text-control transition-colors duration-150 sm:px-4',
                  focusRing,
                  active
                    ? 'bg-selected text-ink'
                    : 'text-ink-secondary hover:bg-hover hover:text-ink',
                )}
              >
                {t(SECTION_LABEL_KEY[section])}
              </Link>
            </li>
          )
        })}
      </ul>
    </nav>
  )
}
