import type { Locale } from '@/i18n/messages'

export const SITE_ORIGIN = 'https://melofuse.app'

export const INDEXABLE_PATHS = ['/', '/privacy', '/terms'] as const

export type IndexablePath = (typeof INDEXABLE_PATHS)[number]

export const ROBOTS_INDEXABLE = 'index, follow'
export const ROBOTS_PRIVATE = 'noindex, follow'

export const STRUCTURED_DATA_ID = 'melofuse-structured-data'

export const SITE_NAME = 'Melofuse'
const SITE_ALTERNATE_NAME = new URL(SITE_ORIGIN).hostname

export const SOCIAL_IMAGE_URL = `${SITE_ORIGIN}/social-preview.png`
export const SOCIAL_IMAGE_WIDTH = '1280'
export const SOCIAL_IMAGE_HEIGHT = '640'
export const SOCIAL_IMAGE_ALT =
  'Melofuse logo on a dark background, with the tagline Fuse the music you love into new playlists, plus Mix, Discover, and Create with AI.'

export const DOCUMENT_TITLE: Record<Locale, string> = {
  en: 'Melofuse — Playlist generator for Spotify',
  es: 'Melofuse — Generador de playlists para Spotify',
  pt: 'Melofuse — Gerador de playlists para o Spotify',
}

const LANDING_DESCRIPTION: Record<Locale, string> = {
  en: 'Fuse the music you love into Spotify playlists. Generate from artists, genres, or songs, discover related music, or describe what you want with Create with AI.',
  es: 'Fusiona la música que te gusta en playlists de Spotify. Genera desde artistas, géneros o canciones, descubre música relacionada o describe lo que quieres con Crear con IA.',
  pt: 'Una as músicas que você ama em playlists do Spotify. Gere a partir de artistas, gêneros ou músicas, descubra músicas relacionadas ou descreva o que quer com Criar com IA.',
}

const PRIVACY_TITLE: Record<Locale, string> = {
  en: 'Privacy Policy',
  es: 'Política de privacidad',
  pt: 'Política de privacidade',
}

const PRIVACY_DESCRIPTION: Record<Locale, string> = {
  en: 'How Melofuse handles information when you discover music and build playlists, what stays in your browser, and what is stored if you connect Spotify.',
  es: 'Cómo Melofuse trata la información cuando descubres música y armas playlists, qué queda en el navegador y qué se guarda si conectas Spotify.',
  pt: 'Como o Melofuse trata as informações quando você descobre música e monta playlists, o que fica no navegador e o que é guardado se você conecta o Spotify.',
}

const TERMS_TITLE: Record<Locale, string> = {
  en: 'Terms of Use',
  es: 'Términos de uso',
  pt: 'Termos de Uso',
}

const TERMS_DESCRIPTION: Record<Locale, string> = {
  en: 'Terms of Use for Melofuse, a free application that builds Spotify playlists from artists, genres, songs, or a description you write.',
  es: 'Términos de uso de Melofuse, una aplicación gratuita que arma playlists de Spotify a partir de artistas, géneros, canciones o una descripción.',
  pt: 'Termos de Uso do Melofuse, um aplicativo gratuito que monta playlists do Spotify a partir de artistas, gêneros, músicas ou uma descrição.',
}

type PublicPage = Readonly<{
  title: string
  description: string
  canonical: string
  structuredData: boolean
}>

export function htmlLanguage(locale: Locale): string {
  return locale === 'pt' ? 'pt-BR' : locale
}

export function canonicalUrl(pathname: IndexablePath): string {
  return pathname === '/' ? `${SITE_ORIGIN}/` : `${SITE_ORIGIN}${pathname}`
}

export function isIndexablePath(pathname: string): pathname is IndexablePath {
  return (INDEXABLE_PATHS as readonly string[]).includes(pathname)
}

export function landingStructuredData(locale: Locale) {
  return {
    '@context': 'https://schema.org',
    '@graph': [webSiteStructuredData(), webApplicationStructuredData(locale)],
  }
}

function webSiteStructuredData() {
  return {
    '@type': 'WebSite',
    name: SITE_NAME,
    alternateName: SITE_ALTERNATE_NAME,
    url: canonicalUrl('/'),
  }
}

export function webApplicationStructuredData(locale: Locale) {
  return {
    '@type': 'WebApplication',
    name: SITE_NAME,
    url: canonicalUrl('/'),
    description: LANDING_DESCRIPTION[locale],
    applicationCategory: 'MusicApplication',
    operatingSystem: 'Web',
    browserRequirements: 'Requires JavaScript and a modern web browser.',
    offers: {
      '@type': 'Offer',
      price: '0',
      priceCurrency: 'USD',
    },
  }
}

export function applyRouteMetadata(pathname: string, locale: Locale) {
  document.documentElement.lang = htmlLanguage(locale)

  const page = publicPage(pathname, locale)
  if (!page) {
    applyPrivateMetadata(locale)
    return
  }

  document.title = page.title
  upsertMeta('name', 'description', page.description)
  upsertMeta('name', 'robots', ROBOTS_INDEXABLE)
  upsertCanonical(page.canonical)
  upsertMeta('property', 'og:type', 'website')
  upsertMeta('property', 'og:site_name', SITE_NAME)
  upsertMeta('property', 'og:title', page.title)
  upsertMeta('property', 'og:description', page.description)
  upsertMeta('property', 'og:url', page.canonical)
  syncShareImage(true)
  upsertMeta('name', 'twitter:card', 'summary_large_image')
  upsertMeta('name', 'twitter:title', page.title)
  upsertMeta('name', 'twitter:description', page.description)
  syncStructuredData(locale, page.structuredData)
}

export function publicPage(pathname: string, locale: Locale): PublicPage | null {
  if (pathname === '/') {
    return {
      title: DOCUMENT_TITLE[locale],
      description: LANDING_DESCRIPTION[locale],
      canonical: canonicalUrl('/'),
      structuredData: true,
    }
  }
  if (pathname === '/privacy') {
    return {
      title: `${PRIVACY_TITLE[locale]} · Melofuse`,
      description: PRIVACY_DESCRIPTION[locale],
      canonical: canonicalUrl('/privacy'),
      structuredData: false,
    }
  }
  if (pathname === '/terms') {
    return {
      title: `${TERMS_TITLE[locale]} · Melofuse`,
      description: TERMS_DESCRIPTION[locale],
      canonical: canonicalUrl('/terms'),
      structuredData: false,
    }
  }
  return null
}

function applyPrivateMetadata(locale: Locale) {
  upsertMeta('name', 'description', LANDING_DESCRIPTION[locale])
  upsertMeta('name', 'robots', ROBOTS_PRIVATE)
  upsertCanonical(null)
  upsertMeta('property', 'og:title', null)
  upsertMeta('property', 'og:description', null)
  upsertMeta('property', 'og:url', null)
  syncShareImage(false)
  upsertMeta('name', 'twitter:card', null)
  upsertMeta('name', 'twitter:title', null)
  upsertMeta('name', 'twitter:description', null)
  syncStructuredData(locale, false)
}

function syncShareImage(include: boolean) {
  upsertMeta('property', 'og:image', include ? SOCIAL_IMAGE_URL : null)
  upsertMeta('property', 'og:image:alt', include ? SOCIAL_IMAGE_ALT : null)
  upsertMeta('property', 'og:image:width', include ? SOCIAL_IMAGE_WIDTH : null)
  upsertMeta('property', 'og:image:height', include ? SOCIAL_IMAGE_HEIGHT : null)
  upsertMeta('name', 'twitter:image', include ? SOCIAL_IMAGE_URL : null)
  upsertMeta('name', 'twitter:image:alt', include ? SOCIAL_IMAGE_ALT : null)
}

function upsertMeta(
  attribute: 'name' | 'property',
  key: string,
  content: string | null,
) {
  const selector = `meta[${attribute}="${key}"]`
  const existing = document.head.querySelector(selector)
  if (content === null) {
    existing?.remove()
    return
  }

  const element = existing ?? document.createElement('meta')
  if (!existing) {
    element.setAttribute(attribute, key)
    document.head.appendChild(element)
  }
  element.setAttribute('content', content)
}

function upsertCanonical(href: string | null) {
  const existing = document.head.querySelector('link[rel="canonical"]')
  if (href === null) {
    existing?.remove()
    return
  }

  const link = existing ?? document.createElement('link')
  if (!existing) {
    link.setAttribute('rel', 'canonical')
    document.head.appendChild(link)
  }
  link.setAttribute('href', href)
}

function syncStructuredData(locale: Locale, include: boolean) {
  const existing = document.getElementById(STRUCTURED_DATA_ID)
  if (!include) {
    existing?.remove()
    return
  }

  const script = existing ?? document.createElement('script')
  if (!existing) {
    script.id = STRUCTURED_DATA_ID
    script.setAttribute('type', 'application/ld+json')
    document.head.appendChild(script)
  }
  script.textContent = JSON.stringify(landingStructuredData(locale))
}
