import type { MessageKey } from '@/i18n/messages'
import { isAiCreationEnabled } from '@/lib/ai-creation'
import {
  AI_PATH,
  APP_HOME_PATH,
  DISCOVER_PATH,
  LIBRARY_PATH,
  MIX_PATH,
  STATS_PATH,
} from '@/lib/app-routes'

export type AppSection = 'create' | 'library'

export type SectionLink = Readonly<{
  to: string
  labelKey: MessageKey
}>

export const SECTION_LABEL_KEY: Record<AppSection, MessageKey> = {
  create: 'nav.createSection',
  library: 'nav.library',
}

export const SECTION_HOME_PATH: Record<AppSection, string> = {
  create: APP_HOME_PATH,
  library: LIBRARY_PATH,
}

export const SECTION_MENU_LABEL_KEY: Record<AppSection, MessageKey> = {
  create: 'nav.createMenu',
  library: 'nav.libraryMenu',
}

export const SECTION_LINKS: Record<AppSection, readonly SectionLink[]> = {
  create: [
    { to: MIX_PATH, labelKey: 'nav.mix' },
    { to: DISCOVER_PATH, labelKey: 'nav.discover' },
    ...(isAiCreationEnabled()
      ? [{ to: AI_PATH, labelKey: 'nav.ai' } satisfies SectionLink]
      : []),
  ],
  library: [
    { to: LIBRARY_PATH, labelKey: 'nav.libraryPlaylists' },
    { to: STATS_PATH, labelKey: 'nav.stats' },
  ],
}

const SECTION_BY_PATH: Record<string, AppSection> = {
  [APP_HOME_PATH]: 'create',
  [MIX_PATH]: 'create',
  [DISCOVER_PATH]: 'create',
  [AI_PATH]: 'create',
  [LIBRARY_PATH]: 'library',
  [STATS_PATH]: 'library',
}

function normalizePath(pathname: string): string {
  return pathname.length > 1 ? pathname.replace(/\/+$/, '') : pathname
}

export function appSectionOf(pathname: string): AppSection | null {
  return SECTION_BY_PATH[normalizePath(pathname)] ?? null
}

export function isSectionHome(section: AppSection, pathname: string): boolean {
  return normalizePath(pathname) === SECTION_HOME_PATH[section]
}

export function isCreateHome(pathname: string): boolean {
  return normalizePath(pathname) === APP_HOME_PATH
}

export function usesShellWidth(pathname: string): boolean {
  const path = normalizePath(pathname)
  return (
    path === APP_HOME_PATH ||
    path === MIX_PATH ||
    path === DISCOVER_PATH ||
    path === LIBRARY_PATH ||
    path === STATS_PATH ||
    path === AI_PATH
  )
}

export function visibleSections(input: {
  isResolved: boolean
  canGenerate: boolean
  canUseLibrary: boolean
  termsAccepted: boolean
}): AppSection[] {
  if (!input.isResolved || !input.canGenerate || !input.termsAccepted) {
    return []
  }
  return input.canUseLibrary ? ['create', 'library'] : ['create']
}

export function showsSectionLinks(
  section: AppSection | null,
  pathname: string,
  sections: readonly AppSection[],
): section is AppSection {
  if (!section || !sections.includes(section)) {
    return false
  }
  return section !== 'create' || !isCreateHome(pathname)
}
