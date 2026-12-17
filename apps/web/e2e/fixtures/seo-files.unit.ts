import { readFileSync } from 'node:fs'
import path from 'node:path'
import { fileURLToPath } from 'node:url'
import * as appRoutes from '../../src/lib/app-routes'
import { LEGACY_APP_ROUTES } from '../../src/lib/legacy-app-routes'
import {
  DOCUMENT_TITLE,
  INDEXABLE_PATHS,
  ROBOTS_INDEXABLE,
  SITE_ORIGIN,
  SOCIAL_IMAGE_ALT,
  SOCIAL_IMAGE_HEIGHT,
  SOCIAL_IMAGE_URL,
  SOCIAL_IMAGE_WIDTH,
  canonicalUrl,
  landingStructuredData,
  webApplicationStructuredData,
} from '../../src/lib/site-metadata'

const webRoot = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '../..')

function readWebFile(name: string) {
  return readFileSync(path.join(webRoot, name), 'utf8')
}

function pngSize(name: string) {
  const file = readFileSync(path.join(webRoot, 'public', name))
  expect(file.subarray(1, 4).toString('ascii')).toBe('PNG')
  return { width: file.readUInt32BE(16), height: file.readUInt32BE(20) }
}

describe('static search files', () => {
  const indexHtml = readWebFile('index.html')
  const sitemap = readWebFile('public/sitemap.xml')
  const robots = readWebFile('public/robots.txt')
  const headers = readWebFile('public/_headers')
  const redirects = readWebFile('public/_redirects')
  const wrangler = readWebFile('wrangler.jsonc')

  it('matches the landing document to the English metadata', () => {
    const data = webApplicationStructuredData('en')
    const jsonLd = indexHtml.match(
      /<script type="application\/ld\+json" id="melofuse-structured-data">([\s\S]*?)<\/script>/,
    )

    expect(indexHtml).toContain('<html lang="en">')
    expect(indexHtml).toContain(`<title>${DOCUMENT_TITLE.en}</title>`)
    expect(indexHtml).toContain(`property="og:title" content="${DOCUMENT_TITLE.en}"`)
    expect(indexHtml).toContain(`name="twitter:title" content="${DOCUMENT_TITLE.en}"`)
    for (const key of ['name="description"', 'property="og:description"', 'name="twitter:description"']) {
      expect(indexHtml).toContain(`${key}\n      content="${data.description}"`)
    }
    expect(indexHtml).toContain(`content="${ROBOTS_INDEXABLE}"`)
    expect(indexHtml).not.toContain('<link rel="canonical"')
    expect(indexHtml).toContain('canonical.setAttribute(\'href\', pageUrl)')
    expect(indexHtml).toContain('property="og:type" content="website"')
    expect(indexHtml).toContain('property="og:site_name" content="Melofuse"')
    expect(indexHtml).toContain(`property="og:url" content="${SITE_ORIGIN}/"`)
    expect(indexHtml).toContain(`property="og:image" content="${SOCIAL_IMAGE_URL}"`)
    expect(indexHtml).toContain(`property="og:image:alt"\n      content="${SOCIAL_IMAGE_ALT}"`)
    expect(indexHtml).toContain(`property="og:image:width" content="${SOCIAL_IMAGE_WIDTH}"`)
    expect(indexHtml).toContain(`property="og:image:height" content="${SOCIAL_IMAGE_HEIGHT}"`)
    expect(indexHtml).toContain('name="twitter:card" content="summary_large_image"')
    expect(indexHtml).toContain(`name="twitter:image" content="${SOCIAL_IMAGE_URL}"`)
    expect(indexHtml).toContain(`name="twitter:image:alt"\n      content="${SOCIAL_IMAGE_ALT}"`)
    expect(jsonLd).not.toBeNull()
    expect(indexHtml.match(/application\/ld\+json/g)).toHaveLength(1)
    expect(JSON.parse(jsonLd?.[1] ?? '')).toEqual(landingStructuredData('en'))
    for (const pathname of INDEXABLE_PATHS) {
      expect(indexHtml).toContain(`path === '${pathname}'`)
    }
  })

  it('declares icons that exist, including a square raster larger than 48px', () => {
    const doc = new DOMParser().parseFromString(indexHtml, 'text/html')
    const icons = [...doc.querySelectorAll('link[rel="icon"]')].map((link) => [
      link.getAttribute('href'),
      link.getAttribute('type'),
      link.getAttribute('sizes'),
    ])

    expect(icons).toEqual([
      ['/favicon.ico?v=3', null, '16x16 24x24 32x32 48x48'],
      ['/favicon-96x96.png', 'image/png', '96x96'],
      ['/favicon.svg?v=3', 'image/svg+xml', 'any'],
    ])
    expect(doc.querySelector('link[rel="apple-touch-icon"]')?.getAttribute('href')).toBe(
      '/apple-touch-icon.png?v=3',
    )
    expect(pngSize('favicon-96x96.png')).toEqual({ width: 96, height: 96 })
    expect(pngSize('apple-touch-icon.png')).toEqual({ width: 180, height: 180 })
  })

  it('lists each public page once on the canonical origin', () => {
    const doc = new DOMParser().parseFromString(sitemap, 'text/xml')
    const locs = [...doc.getElementsByTagName('loc')].map((node) => node.textContent)

    expect(doc.querySelector('parsererror')).toBeNull()
    expect(locs).toEqual(INDEXABLE_PATHS.map((pathname) => canonicalUrl(pathname)))
    expect(new Set(locs).size).toBe(locs.length)
    expect(sitemap).not.toMatch(/lastmod|changefreq|priority/)
    for (const loc of locs) {
      expect(loc?.startsWith(`${SITE_ORIGIN}/`)).toBe(true)
    }
  })

  it('points robots.txt at the sitemap and does not block rendering assets', () => {
    expect(robots.match(/^Sitemap: .+$/gm)).toEqual([
      `Sitemap: ${SITE_ORIGIN}/sitemap.xml`,
    ])
    expect(robots).toMatch(/^Allow: \/$/m)
    expect(robots).not.toMatch(/^Disallow:/m)
    expect(robots).not.toMatch(/\.js|\.css|\/assets/)
  })

  it('publishes the branded social preview unchanged', () => {
    const brand = readFileSync(
      path.resolve(webRoot, '../../docs/brand/social-preview.png'),
    )
    const published = readFileSync(path.join(webRoot, 'public/social-preview.png'))

    expect(published.equals(brand)).toBe(true)
  })

  it('sends noindex for every private route', () => {
    const noindexRules = headers
      .split(/\n\n+/)
      .filter((block) => block.includes('X-Robots-Tag: noindex, follow'))
      .map((block) => block.split('\n')[0])

    for (const pathname of Object.values(appRoutes)) {
      const isCovered = noindexRules.some((rule) =>
        rule.endsWith('/*')
          ? pathname.startsWith(rule.slice(0, -1))
          : pathname === rule,
      )
      expect(isCovered, pathname).toBe(true)
    }
  })

  it('redirects exactly the former app URLs, in one hop and without wildcards', () => {
    const rules = redirects
      .trim()
      .split('\n')
      .map((line) => line.split(/\s+/))
    const expected = Object.entries(LEGACY_APP_ROUTES).flatMap(([from, to]) => [
      [from, to, '302'],
      [`${from}/`, to, '302'],
    ])

    expect(rules).toEqual(expected)
    const sources = new Set(rules.map(([from]) => from))
    for (const [from, to] of rules) {
      expect(from).not.toMatch(/[*:]/)
      expect(sources.has(to)).toBe(false)
      expect(Object.values(appRoutes)).toContain(to)
    }
  })

  it('answers unknown paths with a 404 and leaves the search files as static assets', () => {
    expect(wrangler).toContain('"not_found_handling": "404-page"')
    expect(wrangler).not.toContain('sitemap.xml')
    expect(wrangler).not.toContain('robots.txt')
    expect(headers).toContain('X-Robots-Tag: noindex, follow')
    expect(headers).not.toMatch(/^\/(?:privacy|terms|robots\.txt|sitemap\.xml)/m)
  })
})
