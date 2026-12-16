import { useEffect } from 'react'
import { Link, Navigate } from 'react-router-dom'
import { ArrowRight, Lock } from 'lucide-react'
import { useAuthError } from '@/hooks/use-auth-error'
import { useCapabilities } from '@/hooks/use-capabilities'
import { buttonVariants } from '@/components/ui/button'
import { AuthErrorNotice } from '@/components/layout/auth-error-notice'
import { ConnectSpotifyButton } from '@/components/layout/connect-spotify-button'
import { SpotifyAccessLink } from '@/components/layout/spotify-access-link'
import { LanguageSwitcher } from '@/components/layout/language-switcher'
import { MelofuseLogo } from '@/components/brand/melofuse-mark'
import { LandingHeroArt } from '@/components/landing/landing-hero-art'
import { CreationMethodArt } from '@/components/home/creation-method-art'
import { Footer } from '@/components/layout/footer'
import { useT } from '@/i18n/use-t'
import { isAiCreationEnabled } from '@/lib/ai-creation'
import { clearAppReturnTarget } from '@/lib/app-return-target'
import { APP_HOME_PATH } from '@/lib/app-routes'
import type { AppCapabilities } from '@/lib/capabilities'
import { CREATION_METHODS, creationMethodLimit } from '@/lib/creation-methods'
import { cn, focusRing, shellGutter } from '@/lib/utils'

export function LandingPage() {
  const capabilities = useCapabilities()
  const isAuthenticated = capabilities.mode === 'spotify'
  const showConnect =
    capabilities.isResolved && !isAuthenticated && capabilities.canGenerate
  const {
    error: authError,
    hasReport: hasAuthReport,
    dismiss: dismissAuthError,
  } = useAuthError()
  const t = useT()

  useEffect(() => {
    if (hasAuthReport) {
      clearAppReturnTarget()
    }
  }, [hasAuthReport])

  if (capabilities.isResolved && isAuthenticated && !hasAuthReport) {
    return <Navigate to={APP_HOME_PATH} replace />
  }

  return (
    <div className="bg-atmosphere relative flex min-h-svh flex-col overflow-x-hidden">
      <header
        className={cn(
          shellGutter,
          'relative z-20 flex h-14 items-center justify-between gap-4 lg:h-17',
        )}
      >
        <Link
          to="/"
          className={cn(
            'inline-flex items-center rounded-control transition-opacity hover:opacity-80',
            focusRing,
          )}
        >
          <MelofuseLogo />
        </Link>
        <div className="flex items-center gap-0.5 sm:gap-1">
          <LanguageSwitcher />
          {showConnect ? <ConnectSpotifyButton compact /> : null}
        </div>
      </header>

      {authError ? (
        <div className={cn(shellGutter, 'relative z-20 w-full')}>
          <AuthErrorNotice error={authError} onDismiss={dismissAuthError} />
        </div>
      ) : null}

      <main tabIndex={-1} className="relative z-10 flex-1 outline-none">
        <section
          className={cn(
            shellGutter,
            'grid items-center gap-12 pb-16 pt-10 lg:grid-cols-[minmax(0,1fr)_minmax(0,34rem)] lg:gap-14 xl:grid-cols-[minmax(0,1fr)_minmax(0,36rem)] lg:pb-24 lg:pt-16',
          )}
        >
          <div className="max-w-xl space-y-6 animate-fade-up lg:max-w-none">
            <h1 className="type-display max-w-[16ch] text-ink">
              {t('brand.tagline')}
            </h1>
            <p className="type-lede max-w-[46ch] text-ink-secondary">
              {t(
                isAiCreationEnabled()
                  ? 'brand.descriptionWithAi'
                  : 'brand.description',
              )}
            </p>
            <LandingActions capabilities={capabilities} />
          </div>

          <div className="flex justify-center animate-fade-in lg:justify-end">
            <LandingHeroArt />
          </div>
        </section>

        <WaysToStart />
      </main>

      <Footer />
    </div>
  )
}

function LandingActions({
  capabilities,
}: Readonly<{ capabilities: AppCapabilities }>) {
  const t = useT()

  if (!capabilities.isResolved) {
    return null
  }

  if (capabilities.mode === 'spotify') {
    return (
      <Link to={APP_HOME_PATH} className={buttonVariants({ size: 'lg' })}>
        {t('landing.ctaOpenApp')}
        <ArrowRight aria-hidden className="size-4.5" />
      </Link>
    )
  }

  return (
    <div className="space-y-4">
      <div className="flex flex-wrap items-center gap-3">
        {capabilities.canGenerate ? (
          <>
            <Link to={APP_HOME_PATH} className={buttonVariants({ size: 'lg' })}>
              {t('landing.ctaGuest')}
              <ArrowRight aria-hidden className="size-4.5" />
            </Link>
            <ConnectSpotifyButton size="lg" variant="outline" />
          </>
        ) : (
          <ConnectSpotifyButton size="lg" variant="default" />
        )}
      </div>
      <p className="flex max-w-[52ch] items-start gap-2.5 text-label font-normal text-ink-secondary">
        <Lock aria-hidden className="mt-0.5 size-4 shrink-0" />
        <span>
          {t(
            capabilities.canGenerate
              ? 'landing.accessNote'
              : 'restricted.landingNote',
          )}{' '}
          <SpotifyAccessLink />
        </span>
      </p>
    </div>
  )
}

function WaysToStart() {
  const t = useT()

  return (
    <section
      aria-labelledby="landing-ways"
      className="border-t border-divider bg-surface/60"
    >
      <div className={cn(shellGutter, 'space-y-8 py-12 sm:py-14')}>
        <h2 id="landing-ways" className="type-title text-ink">
          {t('landing.waysTitle')}
        </h2>
        <ul
          className={cn(
            'm-0 grid list-none gap-10 p-0 md:gap-6',
            CREATION_METHODS.length > 2 ? 'md:grid-cols-3' : 'md:grid-cols-2',
          )}
        >
          {CREATION_METHODS.map((method) => {
            const limit = creationMethodLimit(method.id, t)
            return (
              <li key={method.id} className="min-w-0 space-y-5">
                <div
                  aria-hidden
                  className="flex min-h-52 items-center rounded-panel border border-divider bg-panel p-5 sm:p-6"
                >
                  <div className="w-full">
                    <CreationMethodArt id={method.id} />
                  </div>
                </div>
                <div className="space-y-2">
                  <h3 className="type-title text-ink">{t(method.labelKey)}</h3>
                  <p className="max-w-[40ch] text-ink-secondary">
                    {t(method.descriptionKey)}
                  </p>
                  {limit ? (
                    <p className="type-caption text-ink-muted">{limit}</p>
                  ) : null}
                </div>
              </li>
            )
          })}
        </ul>
      </div>
    </section>
  )
}
