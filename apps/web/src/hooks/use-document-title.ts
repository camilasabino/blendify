import { useLayoutEffect } from 'react'
import { useLocaleStore } from '@/i18n/use-locale'
import { DOCUMENT_TITLE } from '@/lib/site-metadata'

export function useDocumentTitle(pageTitle: string) {
  const locale = useLocaleStore((state) => state.locale)

  useLayoutEffect(() => {
    document.title = `${pageTitle} · Melofuse`
    return () => {
      document.title = DOCUMENT_TITLE[locale]
    }
  }, [locale, pageTitle])
}
