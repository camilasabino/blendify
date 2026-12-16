import { readFileSync } from 'node:fs'
import path from 'node:path'
import { fileURLToPath } from 'node:url'
import { describe, expect, it } from 'vitest'
import { renderRouteDocuments, type RouteDocuments } from './route-documents'

const template = readFileSync(
  path.resolve(path.dirname(fileURLToPath(import.meta.url)), '../index.html'),
  'utf8',
)

const routes: RouteDocuments = {
  publicPages: [
    {
      path: '/',
      title: 'Home title',
      description: 'Home description',
      canonical: 'https://melofuse.app/',
      structuredData: true,
    },
    {
      path: '/terms',
      title: 'Terms "title"',
      description: 'Terms & description',
      canonical: 'https://melofuse.app/terms',
      structuredData: false,
    },
  ],
  privatePaths: ['/create', '/create/mix', '/library'],
}

const documents = renderRouteDocuments(template, routes)

function parse(fileName: string) {
  return new DOMParser().parseFromString(documents.get(fileName) ?? '', 'text/html')
}

function meta(doc: Document, selector: string) {
  return doc.querySelector(`meta[${selector}]`)?.getAttribute('content') ?? null
}

describe('renderRouteDocuments', () => {
  it('emits one document per known route plus the not-found document', () => {
    expect([...documents.keys()].sort()).toEqual([
      '404.html',
      'create.html',
      'create/mix.html',
      'index.html',
      'library.html',
      'terms.html',
    ])
  })

  it('gives a public page its own metadata before any script runs', () => {
    const doc = parse('terms.html')

    expect(doc.title).toBe('Terms "title"')
    expect(meta(doc, 'name="description"')).toBe('Terms & description')
    expect(meta(doc, 'name="robots"')).toBe('index, follow')
    expect(meta(doc, 'property="og:title"')).toBe('Terms "title"')
    expect(meta(doc, 'property="og:description"')).toBe('Terms & description')
    expect(meta(doc, 'property="og:url"')).toBe('https://melofuse.app/terms')
    expect(meta(doc, 'name="twitter:title"')).toBe('Terms "title"')
    expect(meta(doc, 'name="twitter:description"')).toBe('Terms & description')
    expect(doc.querySelector('script[type="application/ld+json"]')).toBeNull()
  })

  it.each([
    ['index.html', 'https://melofuse.app/'],
    ['terms.html', 'https://melofuse.app/terms'],
  ])('puts a single canonical in %s ahead of the inline script', (fileName, href) => {
    const html = documents.get(fileName) ?? ''
    const canonicals = parse(fileName).querySelectorAll('link[rel="canonical"]')

    expect([...canonicals].map((link) => link.getAttribute('href'))).toEqual([href])
    expect(html.indexOf('<link rel="canonical"')).toBeLessThan(html.indexOf('<script'))
  })

  it('keeps structured data on the landing document', () => {
    expect(
      parse('index.html').querySelector('script[type="application/ld+json"]'),
    ).not.toBeNull()
  })

  it.each(['create.html', 'create/mix.html', 'library.html', '404.html'])(
    'serves %s as noindex without canonical, page URL or structured data',
    (fileName) => {
      const doc = parse(fileName)

      expect(meta(doc, 'name="robots"')).toBe('noindex, follow')
      expect(doc.querySelector('link[rel="canonical"]')).toBeNull()
      expect(meta(doc, 'property="og:url"')).toBeNull()
      expect(doc.querySelector('script[type="application/ld+json"]')).toBeNull()
    },
  )

  it('fails the build when the template no longer has an expected tag', () => {
    expect(() =>
      renderRouteDocuments(template.replace('name="robots"', 'name="other"'), routes),
    ).toThrow(/no match/)
  })
})
