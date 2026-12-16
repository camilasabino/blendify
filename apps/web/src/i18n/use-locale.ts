import { create } from 'zustand'
import { applyRouteMetadata, DOCUMENT_TITLE } from '@/lib/site-metadata'
import { isLocale, type Locale } from './messages'

export { DOCUMENT_TITLE }

const STORAGE_KEY = 'melofuse.locale'

const LOCALE_QUERY_PARAM = 'lang'

function readStoredLocale(): Locale | null {
  try {
    const stored = localStorage.getItem(STORAGE_KEY)
    if (stored && isLocale(stored)) {
      return stored
    }
  } catch {
    void 0
  }
  return null
}

function persistLocale(locale: Locale) {
  try {
    localStorage.setItem(STORAGE_KEY, locale)
  } catch {
    void 0
  }
}

export function parseLocaleFromSearch(search: string): Locale | null {
  const value = new URLSearchParams(search).get(LOCALE_QUERY_PARAM)?.trim().toLowerCase()
  return value && isLocale(value) ? value : null
}

export function detectLocale(): Locale {
  if (typeof window !== 'undefined') {
    const fromUrl = parseLocaleFromSearch(window.location.search)
    if (fromUrl) {
      persistLocale(fromUrl)
      return fromUrl
    }
  }
  const stored = readStoredLocale()
  if (stored) {
    return stored
  }
  if (typeof navigator !== 'undefined') {
    const lang = navigator.language.toLowerCase()
    if (lang.startsWith('pt')) {
      return 'pt'
    }
    if (lang.startsWith('es')) {
      return 'es'
    }
  }
  return 'en'
}

function syncDocumentLocale(locale: Locale) {
  if (typeof document === 'undefined' || typeof window === 'undefined') {
    return
  }
  applyRouteMetadata(window.location.pathname, locale)
}

type LocaleState = {
  locale: Locale
  setLocale: (locale: Locale) => void
}

export const useLocaleStore = create<LocaleState>((set) => ({
  locale: detectLocale(),
  setLocale: (locale) => {
    persistLocale(locale)
    syncDocumentLocale(locale)
    set({ locale })
  },
}))

syncDocumentLocale(useLocaleStore.getState().locale)
