import { Link } from 'react-router-dom'
import { BlendifyMark } from '@/components/brand/blendify-mark'
import { Footer } from '@/components/layout/footer'
import { LanguageSwitcher } from '@/components/layout/language-switcher'
import { useDocumentTitle } from '@/hooks/use-document-title'
import { useLocaleStore } from '@/i18n/use-locale'
import { cn, focusRing, shellGutter } from '@/lib/utils'
import {
  formatLegalDate,
  LEGAL_CONTACT_EMAIL,
  type LegalDocument,
} from '@/components/legal/legal-document'

const linkClass = cn(
  'rounded-control text-accent-fg underline underline-offset-4 transition-colors hover:text-amber-300',
  focusRing,
)

function withEmail(text: string): string {
  return text.replaceAll('{email}', LEGAL_CONTACT_EMAIL)
}

type LegalDocumentViewProps = Readonly<{
  documents: Record<'en' | 'es' | 'pt', LegalDocument>
  updatedIso: string
  version?: string
}>

export function LegalDocumentView({
  documents,
  updatedIso,
  version = '',
}: LegalDocumentViewProps) {
  const locale = useLocaleStore((state) => state.locale)
  const document = documents[locale]
  useDocumentTitle(document.title)

  return (
    <div className="flex min-h-svh flex-col">
      <header
        className={cn(shellGutter, 'flex items-center justify-between gap-4 py-6')}
      >
        <Link
          to="/"
          className={cn(
            'inline-flex items-center rounded-control transition-opacity hover:opacity-80',
            focusRing,
          )}
        >
          <BlendifyMark />
        </Link>
        <LanguageSwitcher />
      </header>
      <main tabIndex={-1} className={cn(shellGutter, 'flex-1 pb-16 outline-none')}>
        <article className="mx-auto w-full max-w-prose space-y-10">
          <header className="space-y-2">
            <h1 className="font-display text-3xl font-bold tracking-tight text-cream-50 sm:text-4xl">
              {document.title}
            </h1>
            <p className="text-sm text-cream-400">
              {document.updated
                .replace('{date}', formatLegalDate(updatedIso, locale))
                .replace('{version}', version)}
            </p>
            <p className="pt-2 leading-relaxed text-cream-200">{document.intro}</p>
          </header>
          {document.sections.map((section) => (
            <section key={section.title} className="space-y-3">
              <h2 className="font-display text-xl font-semibold text-cream-50">
                {section.title}
              </h2>
              {section.body.map((block, index) =>
                typeof block === 'string' ? (
                  <p
                    key={`${section.title}-${index}`}
                    className="leading-relaxed text-cream-200"
                  >
                    {withEmail(block)}
                  </p>
                ) : (
                  <ul
                    key={`${section.title}-${index}`}
                    className="space-y-2 pl-5"
                  >
                    {block.map((item) => (
                      <li
                        key={item}
                        className="list-disc leading-relaxed text-cream-200 marker:text-cream-500"
                      >
                        {withEmail(item)}
                      </li>
                    ))}
                  </ul>
                ),
              )}
            </section>
          ))}
          <nav aria-label={document.title} className="border-t border-divider pt-6">
            <ul className="flex flex-col gap-3">
              {document.resources.map((resource) => (
                <li key={resource.href}>
                  {resource.href.startsWith('/') ? (
                    <Link to={resource.href} className={linkClass}>
                      {resource.label}
                    </Link>
                  ) : (
                    <a
                      href={resource.href}
                      target="_blank"
                      rel="noopener noreferrer"
                      className={linkClass}
                    >
                      {resource.label}
                    </a>
                  )}
                </li>
              ))}
              <li>
                <a href={`mailto:${LEGAL_CONTACT_EMAIL}`} className={linkClass}>
                  {withEmail(document.contactLink)}
                </a>
              </li>
            </ul>
          </nav>
        </article>
      </main>
      <Footer />
    </div>
  )
}
