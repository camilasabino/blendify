import type { MessageKey } from '@/i18n/messages'
import { isAiCreationEnabled } from '@/lib/ai-creation'
import { AI_PATH, DISCOVER_PATH, MIX_PATH } from '@/lib/app-routes'

export type CreationMethodId = 'mix' | 'discover' | 'ai'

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
