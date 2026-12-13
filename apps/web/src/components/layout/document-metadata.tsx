import { useLayoutEffect } from 'react'
import { useLocation } from 'react-router-dom'
import { useLocaleStore } from '@/i18n/use-locale'
import { applyRouteMetadata } from '@/lib/site-metadata'

export function DocumentMetadata() {
  const { pathname } = useLocation()
  const locale = useLocaleStore((state) => state.locale)

  useLayoutEffect(() => {
    applyRouteMetadata(pathname, locale)
  }, [pathname, locale])

  return null
}
