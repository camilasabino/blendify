import { useId } from 'react'
import { CreationMethodCard } from '@/components/home/creation-method-card'
import { RecentPlaylists } from '@/components/home/recent-playlists'
import { ResumeCreation } from '@/components/home/resume-creation'
import { ConnectSpotifyButton } from '@/components/layout/connect-spotify-button'
import { SpotifyAccessActions } from '@/components/layout/spotify-access-restricted'
import { PageContainer } from '@/components/ui/page-container'
import { PageHeader } from '@/components/ui/page-header'
import { useCapabilities } from '@/hooks/use-capabilities'
import { useDocumentTitle } from '@/hooks/use-document-title'
import { useRecentPlaylists } from '@/hooks/use-recent-playlists'
import { useT } from '@/i18n/use-t'
import type { MessageKey } from '@/i18n/messages'
import type { AppCapabilities } from '@/lib/capabilities'
import { CREATION_METHODS } from '@/lib/creation-methods'
import { readPersistToLibraryPreference } from '@/lib/persist-to-library-preference'
import { cn } from '@/lib/utils'

function homeDescriptionKey(
  capabilities: AppCapabilities,
  restricted: boolean,
): MessageKey {
  if (restricted) {
    return capabilities.mode === 'guest'
      ? 'restricted.guestBody'
      : 'restricted.accountBody'
  }
  return capabilities.mode === 'spotify' ? 'home.subtitleSpotify' : 'home.subtitle'
}

export function AppHomePage() {
  const t = useT()
  const capabilities = useCapabilities()
  useDocumentTitle(t('nav.createSection'))

  const isRestricted = capabilities.isResolved && !capabilities.canGenerate
  const isSpotify = capabilities.isResolved && capabilities.mode === 'spotify'
  const isGuest = capabilities.isResolved && capabilities.mode === 'guest'
  const recent = useRecentPlaylists(isSpotify && !isRestricted)
  const showWelcome =
    isSpotify &&
    !isRestricted &&
    recent.data?.playlists.length === 0 &&
    readPersistToLibraryPreference()

  return (
    <PageContainer className="space-y-10">
      <div className="space-y-6">
        <PageHeader
          eyebrow={showWelcome ? t('home.welcome') : undefined}
          title={t('home.title')}
          description={t(homeDescriptionKey(capabilities, isRestricted))}
        />
        {isRestricted ? <SpotifyAccessActions /> : null}
      </div>

      {capabilities.isResolved && !isRestricted ? <ResumeCreation /> : null}

      <ul
        aria-label={t('home.actionsLabel')}
        className={cn(
          'grid list-none gap-4 p-0',
          CREATION_METHODS.length > 2
            ? 'md:grid-cols-2 lg:grid-cols-3'
            : 'md:grid-cols-2',
        )}
      >
        {CREATION_METHODS.map((method) => (
          <li key={method.id} className="min-w-0">
            <CreationMethodCard method={method} interactive={!isRestricted} />
          </li>
        ))}
      </ul>

      {isSpotify && !isRestricted ? <RecentPlaylists /> : null}

      {isGuest && !isRestricted ? <ConnectSpotifySection /> : null}
    </PageContainer>
  )
}

function ConnectSpotifySection() {
  const t = useT()
  const headingId = useId()

  return (
    <section
      aria-labelledby={headingId}
      className="flex max-w-3xl flex-wrap items-center gap-4 rounded-panel border border-divider bg-card p-5"
    >
      <div className="w-full min-w-0 space-y-1 sm:flex-1">
        <h2 id={headingId} className="type-heading text-ink">
          {t('home.connectTitle')}
        </h2>
        <p className="text-ink-secondary">{t('home.connectBody')}</p>
      </div>
      <ConnectSpotifyButton variant="secondary" />
    </section>
  )
}
