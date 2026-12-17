import { fireEvent, render, screen } from '@testing-library/react'
import { MemoryRouter, Route, Routes, useNavigate } from 'react-router-dom'
import { DocumentMetadata } from '@/components/layout/document-metadata'
import { useDocumentTitle } from '@/hooks/use-document-title'
import { useLocaleStore } from '@/i18n/use-locale'
import { PRIVACY_POLICY } from '@/pages/privacy-policy-content'
import { TERMS_OF_USE } from '@/pages/terms-of-use-content'
import {
  DOCUMENT_TITLE,
  INDEXABLE_PATHS,
  ROBOTS_INDEXABLE,
  ROBOTS_PRIVATE,
  SITE_ORIGIN,
  SOCIAL_IMAGE_ALT,
  SOCIAL_IMAGE_HEIGHT,
  SOCIAL_IMAGE_URL,
  SOCIAL_IMAGE_WIDTH,
  STRUCTURED_DATA_ID,
  applyRouteMetadata,
  canonicalUrl,
  isIndexablePath,
  landingStructuredData,
  webApplicationStructuredData,
} from './site-metadata'

const LOCALES = ['en', 'es', 'pt'] as const

function clearManagedHead() {
  document.head.querySelectorAll('meta, link[rel="canonical"]').forEach((node) => {
    node.remove()
  })
  document.getElementById(STRUCTURED_DATA_ID)?.remove()
}

beforeEach(() => {
  clearManagedHead()
  useLocaleStore.getState().setLocale('en')
  clearManagedHead()
  document.title = ''
  document.documentElement.lang = 'en'
})

describe('public route metadata', () => {
  it('indexes only the landing page, privacy policy and terms', () => {
    expect(INDEXABLE_PATHS).toEqual(['/', '/privacy', '/terms'])
    expect(isIndexablePath('/spotify-access')).toBe(false)
    expect(isIndexablePath('/create')).toBe(false)
    expect(isIndexablePath('/create/mix')).toBe(false)
    expect(isIndexablePath('/privacy/')).toBe(false)
    expect(isIndexablePath('/apple-touch-icon.png')).toBe(false)
  })

  it.each(LOCALES)('uses the legal document title for %s', (locale) => {
    applyRouteMetadata('/privacy', locale)
    expect(document.title).toBe(`${PRIVACY_POLICY[locale].title} · Melofuse`)

    applyRouteMetadata('/terms', locale)
    expect(document.title).toBe(`${TERMS_OF_USE[locale].title} · Melofuse`)
  })

  it('publishes landing metadata and removes it again after a private route', () => {
    applyRouteMetadata('/', 'en')

    expect(document.documentElement.lang).toBe('en')
    expect(document.title).toBe(DOCUMENT_TITLE.en)
    expect(meta('name', 'description')).toBe(
      webApplicationStructuredData('en').description,
    )
    expect(meta('name', 'robots')).toBe(ROBOTS_INDEXABLE)
    expect(canonical()).toBe(canonicalUrl('/'))
    expect(meta('property', 'og:type')).toBe('website')
    expect(meta('property', 'og:site_name')).toBe('Melofuse')
    expect(meta('property', 'og:title')).toBe(DOCUMENT_TITLE.en)
    expect(meta('property', 'og:url')).toBe(`${SITE_ORIGIN}/`)
    expect(meta('name', 'twitter:card')).toBe('summary_large_image')
    expect(meta('property', 'og:image')).toBe(SOCIAL_IMAGE_URL)
    expect(meta('property', 'og:image:alt')).toBe(SOCIAL_IMAGE_ALT)
    expect(meta('property', 'og:image:width')).toBe(SOCIAL_IMAGE_WIDTH)
    expect(meta('property', 'og:image:height')).toBe(SOCIAL_IMAGE_HEIGHT)
    expect(meta('name', 'twitter:image')).toBe(SOCIAL_IMAGE_URL)
    expect(meta('name', 'twitter:image:alt')).toBe(SOCIAL_IMAGE_ALT)
    expect(structuredData()).toEqual(landingStructuredData('en'))

    document.title = 'Library · Melofuse'
    applyRouteMetadata('/library', 'pt')

    expect(document.title).toBe('Library · Melofuse')
    expect(document.documentElement.lang).toBe('pt-BR')
    expect(meta('name', 'robots')).toBe(ROBOTS_PRIVATE)
    expect(canonical()).toBeNull()
    expect(meta('property', 'og:url')).toBeNull()
    expect(meta('property', 'og:title')).toBeNull()
    expect(meta('property', 'og:image')).toBeNull()
    expect(meta('name', 'twitter:image')).toBeNull()
    expect(meta('name', 'twitter:card')).toBeNull()
    expect(document.getElementById(STRUCTURED_DATA_ID)).toBeNull()
    expect(meta('name', 'description')).toBe(webApplicationStructuredData('pt').description)

    applyRouteMetadata('/', 'en')

    expect(document.title).toBe(DOCUMENT_TITLE.en)
    expect(meta('name', 'robots')).toBe(ROBOTS_INDEXABLE)
    expect(canonical()).toBe(`${SITE_ORIGIN}/`)
    expect(meta('property', 'og:url')).toBe(`${SITE_ORIGIN}/`)
    expect(meta('property', 'og:image')).toBe(SOCIAL_IMAGE_URL)
    expect(structuredData()).toEqual(landingStructuredData('en'))
  })

  it('assigns each public route its own canonical and clears private and unknown routes', () => {
    applyRouteMetadata('/privacy', 'en')
    expect(canonical()).toBe(`${SITE_ORIGIN}/privacy`)
    expect(meta('property', 'og:url')).toBe(`${SITE_ORIGIN}/privacy`)
    expect(meta('property', 'og:image')).toBe(SOCIAL_IMAGE_URL)
    expect(structuredData()).toBeNull()

    applyRouteMetadata('/terms', 'en')
    expect(canonical()).toBe(`${SITE_ORIGIN}/terms`)
    expect(meta('property', 'og:url')).toBe(`${SITE_ORIGIN}/terms`)

    applyRouteMetadata('/spotify-access', 'en')
    expect(meta('name', 'robots')).toBe(ROBOTS_PRIVATE)
    expect(canonical()).toBeNull()
    expect(meta('property', 'og:url')).toBeNull()
    expect(meta('property', 'og:image')).toBeNull()
    expect(structuredData()).toBeNull()

    applyRouteMetadata('/not-a-page', 'en')
    expect(meta('name', 'robots')).toBe(ROBOTS_PRIVATE)
    expect(canonical()).toBeNull()
    expect(meta('property', 'og:url')).toBeNull()
    expect(structuredData()).toBeNull()
  })

  it.each(LOCALES)('declares a single, locale-independent site name for %s', (locale) => {
    applyRouteMetadata('/', locale)

    expect(
      document.head.querySelectorAll('script[type="application/ld+json"]'),
    ).toHaveLength(1)
    const graph: { '@type': string }[] = structuredData()['@graph']
    expect(graph.map((node) => node['@type'])).toEqual(['WebSite', 'WebApplication'])
    expect(graph[0]).toEqual({
      '@type': 'WebSite',
      name: 'Melofuse',
      alternateName: 'melofuse.app',
      url: 'https://melofuse.app/',
    })
    expect(graph[0]).toEqual(landingStructuredData('en')['@graph'][0])
  })

  it.each(LOCALES)(
    'defines Melofuse in the landing description for %s without coined terms or access promises',
    (locale) => {
      applyRouteMetadata('/', locale)
      const description = meta('name', 'description') ?? ''

      expect(description).toMatch(/^(O )?Melofuse (is|es|é) /)
      expect(description).toMatch(/playlists?/i)
      expect(description).toMatch(/Spotify/)
      expect(description.length).toBeLessThanOrEqual(160)
      expect(description).not.toMatch(/Fuselist|Melofusi|Melofus(er|ed)|Guest|Soundiiz|\bfree\b|gratuit/i)
      expect(meta('property', 'og:description')).toBe(description)
      expect(meta('name', 'twitter:description')).toBe(description)
      expect(webApplicationStructuredData(locale).description).toBe(description)
    },
  )

  it.each(LOCALES)('names Melofuse a playlist builder in the landing title for %s', (locale) => {
    applyRouteMetadata('/', locale)
    const title = DOCUMENT_TITLE[locale]

    expect(title).toMatch(/^Melofuse — (Playlist builder|Creador de playlists|Criador de playlists) /)
    expect(title).toMatch(/Spotify$/)
    expect(title).not.toMatch(/generat|generad|gerad/i)
    expect(document.title).toBe(title)
    expect(meta('property', 'og:title')).toBe(title)
    expect(meta('name', 'twitter:title')).toBe(title)
  })

  it('keeps structured data factual', () => {
    const data = webApplicationStructuredData('en')

    expect(data['@type']).toBe('WebApplication')
    expect(data.offers).toEqual({
      '@type': 'Offer',
      price: '0',
      priceCurrency: 'USD',
    })
    expect(data).not.toHaveProperty('aggregateRating')
    expect(data).not.toHaveProperty('review')
  })
})

describe('route changes do not leave search metadata behind', () => {
  it('replaces privacy metadata when opening the app and restores the landing page', () => {
    render(
      <MemoryRouter initialEntries={['/privacy']}>
        <DocumentMetadata />
        <Routes>
          <Route path="/" element={<h1>Landing</h1>} />
          <Route path="/privacy" element={<Titled title="Privacy Policy" />} />
          <Route path="/create" element={<Titled title="Home" />} />
        </Routes>
        <Navigation />
      </MemoryRouter>,
    )

    expect(document.title).toBe('Privacy Policy · Melofuse')
    expect(meta('name', 'robots')).toBe(ROBOTS_INDEXABLE)
    expect(canonical()).toBe(`${SITE_ORIGIN}/privacy`)
    expect(meta('property', 'og:url')).toBe(`${SITE_ORIGIN}/privacy`)
    expect(meta('property', 'og:image')).toBe(SOCIAL_IMAGE_URL)
    expect(document.getElementById(STRUCTURED_DATA_ID)).toBeNull()

    fireEvent.click(screen.getByRole('button', { name: 'to-app' }))

    expect(document.title).toBe('Home · Melofuse')
    expect(meta('name', 'robots')).toBe(ROBOTS_PRIVATE)
    expect(canonical()).toBeNull()
    expect(meta('property', 'og:url')).toBeNull()
    expect(meta('property', 'og:image')).toBeNull()
    expect(meta('name', 'description')).toBe(webApplicationStructuredData('en').description)

    fireEvent.click(screen.getByRole('button', { name: 'to-home' }))

    expect(document.title).toBe(DOCUMENT_TITLE.en)
    expect(meta('name', 'robots')).toBe(ROBOTS_INDEXABLE)
    expect(canonical()).toBe(`${SITE_ORIGIN}/`)
    expect(meta('property', 'og:url')).toBe(`${SITE_ORIGIN}/`)
    expect(meta('name', 'twitter:title')).toBe(DOCUMENT_TITLE.en)
    expect(structuredData()).toEqual(landingStructuredData('en'))
  })
})

function Titled({ title }: Readonly<{ title: string }>) {
  useDocumentTitle(title)
  return <h1>{title}</h1>
}

function Navigation() {
  const navigate = useNavigate()
  return (
    <>
      <button type="button" onClick={() => navigate('/create')}>
        to-app
      </button>
      <button type="button" onClick={() => navigate('/')}>
        to-home
      </button>
    </>
  )
}

function meta(attribute: 'name' | 'property', key: string) {
  return (
    document.head
      .querySelector(`meta[${attribute}="${key}"]`)
      ?.getAttribute('content') ?? null
  )
}

function canonical() {
  return document.head.querySelector('link[rel="canonical"]')?.getAttribute('href') ?? null
}

function structuredData() {
  const script = document.getElementById(STRUCTURED_DATA_ID)
  return script?.textContent ? JSON.parse(script.textContent) : null
}
