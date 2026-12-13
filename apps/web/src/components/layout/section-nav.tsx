import { Link, useLocation } from 'react-router-dom'
import { useT } from '@/i18n/use-t'
import {
  SECTION_LINKS,
  SECTION_MENU_LABEL_KEY,
  type AppSection,
} from '@/lib/app-navigation'
import { cn } from '@/lib/utils'

type SectionNavProps = Readonly<{
  section: AppSection
}>

export function SectionNav({ section }: SectionNavProps) {
  const t = useT()
  const { pathname } = useLocation()
  const links = SECTION_LINKS[section]

  return (
    <nav
      aria-label={t(SECTION_MENU_LABEL_KEY[section])}
      className="mb-8 overflow-x-auto border-b border-divider sm:mb-10"
    >
      <ul className="m-0 flex min-w-max list-none gap-6 p-0">
        {links.map(({ to, labelKey }) => {
          const active = pathname.replace(/\/+$/, '') === to
          return (
            <li key={to}>
              <Link
                to={to}
                aria-current={active ? 'page' : undefined}
                className={cn(
                  '-mb-px inline-flex h-11 items-center whitespace-nowrap border-b-2 text-control transition-colors duration-150 focus-visible:outline-2 focus-visible:-outline-offset-2 focus-visible:outline-focus',
                  active
                    ? 'border-accent text-ink'
                    : 'border-transparent text-ink-secondary hover:text-ink',
                )}
              >
                {t(labelKey)}
              </Link>
            </li>
          )
        })}
      </ul>
    </nav>
  )
}
