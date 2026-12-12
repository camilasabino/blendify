import { mkdir, readFile, writeFile } from 'node:fs/promises'
import { existsSync } from 'node:fs'
import { tmpdir } from 'node:os'
import path from 'node:path'

export const ORIGIN = 'http://127.0.0.1:5173'
export const ARTWORK_HOST = 'artwork.synthetic.test'

const FONTS_CACHE = path.join(tmpdir(), 'blendify-docs-fonts')
const FONTS_HOST = 'https://fonts.gstatic.com/local/'
const USER_AGENT =
  'Mozilla/5.0 (Macintosh; Intel Mac OS X 10_15_7) AppleWebKit/537.36 Chrome/130 Safari/537.36'

const PALETTES = [
  ['#3b2f6b', '#e8a838'],
  ['#12485b', '#f27c5e'],
  ['#5b1f3a', '#f2c14e'],
  ['#1f4d3a', '#c9e265'],
  ['#2a2f6b', '#6fd3d0'],
  ['#6b2f1f', '#f2dfb0'],
  ['#3a1f5b', '#ff8fb1'],
  ['#1f3a5b', '#b7e0ff'],
]

export const cover = (n) => `https://${ARTWORK_HOST}/cover-${n}.svg`
export const artistImage = (n) => `https://${ARTWORK_HOST}/artist-${n}.svg`

function placeholderSvg(n) {
  const [background, accent] = PALETTES[n % PALETTES.length]
  const shape = [
    `<circle cx="150" cy="150" r="${60 + (n % 3) * 15}" fill="${accent}" opacity=".85"/>`,
    `<rect x="70" y="70" width="160" height="160" rx="18" fill="${accent}" opacity=".8" transform="rotate(${15 + n * 7} 150 150)"/>`,
    `<polygon points="150,55 245,235 55,235" fill="${accent}" opacity=".8"/>`,
  ][n % 3]
  return `<svg xmlns="http://www.w3.org/2000/svg" width="300" height="300"><defs><linearGradient id="g" x1="0" y1="0" x2="1" y2="1"><stop offset="0" stop-color="${background}"/><stop offset="1" stop-color="${background}" stop-opacity=".55"/></linearGradient></defs><rect width="300" height="300" fill="url(#g)"/>${shape}<circle cx="${40 + n * 11}" cy="${250 - n * 9}" r="22" fill="#fff" opacity=".12"/></svg>`
}

// The only external request of the whole run, made by Node (never by the
// browser) before any page exists: the public fonts the app itself links.
export async function prepareFonts(webRoot) {
  const cssPath = path.join(FONTS_CACHE, 'local.css')
  if (existsSync(cssPath)) {
    return FONTS_CACHE
  }
  const html = await readFile(path.join(webRoot, 'index.html'), 'utf8')
  const href = /href="(https:\/\/fonts\.googleapis\.com\/css2[^"]*)"/.exec(html)?.[1]
  if (!href) {
    throw new Error('Could not find the Google Fonts stylesheet in apps/web/index.html')
  }
  const response = await fetch(href.replaceAll('&amp;', '&'), {
    headers: { 'user-agent': USER_AGENT },
  })
  let css = await response.text()
  await mkdir(FONTS_CACHE, { recursive: true })
  const urls = [...new Set(css.match(/https:\/\/fonts\.gstatic\.com[^)]*/g) ?? [])]
  for (const [index, url] of urls.entries()) {
    const name = `f${index}.woff2`
    const file = await fetch(url, { headers: { 'user-agent': USER_AGENT } })
    await writeFile(path.join(FONTS_CACHE, name), Buffer.from(await file.arrayBuffer()))
    css = css.replaceAll(url, `${FONTS_HOST}${name}`)
  }
  await writeFile(cssPath, css)
  return FONTS_CACHE
}

export const blocked = []

export async function newIsolatedPage(browser, fontsDir, viewport, extra = {}) {
  const context = await browser.newContext({
    viewport,
    deviceScaleFactor: 1,
    locale: 'en-US',
    serviceWorkers: 'block',
    ...extra,
  })
  await context.route('**/*', async (route) => {
    const url = new URL(route.request().url())
    if (url.origin === ORIGIN || url.protocol === 'data:' || url.protocol === 'blob:') {
      return route.fallback()
    }
    if (url.hostname === 'fonts.googleapis.com' && url.pathname === '/css2') {
      return route.fulfill({
        contentType: 'text/css',
        body: await readFile(path.join(fontsDir, 'local.css')),
      })
    }
    if (url.hostname === 'fonts.gstatic.com' && url.pathname.startsWith('/local/')) {
      return route.fulfill({
        contentType: 'font/woff2',
        body: await readFile(path.join(fontsDir, path.basename(url.pathname))),
      })
    }
    const artwork = /^\/(?:cover|artist)-(\d+)\.svg$/.exec(url.pathname)
    if (url.hostname === ARTWORK_HOST && artwork) {
      return route.fulfill({
        contentType: 'image/svg+xml',
        body: placeholderSvg(Number(artwork[1])),
      })
    }
    blocked.push(`${route.request().method()} ${url.origin}${url.pathname}`)
    return route.abort('blockedbyclient')
  })
  const page = await context.newPage()
  await page.route(`${ORIGIN}/api/**`, (route) =>
    route.fulfill({
      status: 404,
      json: { statusCode: 404, code: 'NOT_FOUND', message: 'Not mocked for documentation screenshots' },
    }),
  )
  return { context, page }
}
