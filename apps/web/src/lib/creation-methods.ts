import { MAX_ARTISTS, MAX_GENRES } from '@melofuse/contracts'
import type { MessageKey } from '@/i18n/messages'
import { isAiCreationEnabled } from '@/lib/ai-creation'
import { AI_PATH, DISCOVER_PATH, MIX_PATH } from '@/lib/app-routes'

export type CreationMethodId = 'mix' | 'discover' | 'ai'

type Translate = (key: MessageKey, vars?: Record<string, string | number>) => string

export type CreationMethod = Readonly<{
  id: CreationMethodId
  to: string
  labelKey: MessageKey
  descriptionKey: MessageKey
}>

export const CREATION_METHODS: readonly CreationMethod[] = [
  {
    id: 'mix',
    to: MIX_PATH,
    labelKey: 'nav.mix',
    descriptionKey: 'home.mixDescription',
  },
  {
    id: 'discover',
    to: DISCOVER_PATH,
    labelKey: 'nav.discover',
    descriptionKey: 'home.discoverDescription',
  },
  ...(isAiCreationEnabled()
    ? [
        {
          id: 'ai',
          to: AI_PATH,
          labelKey: 'nav.ai',
          descriptionKey: 'home.aiDescription',
        } satisfies CreationMethod,
      ]
    : []),
]

export function creationMethodLimit(
  id: CreationMethodId,
  t: Translate,
): string | null {
  switch (id) {
    case 'mix':
      return t('home.mixLimit', { artists: MAX_ARTISTS, genres: MAX_GENRES })
    case 'discover':
      return t('home.discoverLimit')
    case 'ai':
      return null
  }
}
