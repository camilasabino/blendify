import type { Plugin } from 'vite'

export type PublicRouteDocument = Readonly<{
  path: string
  title: string
  description: string
  canonical: string
  structuredData: boolean
}>

export type RouteDocuments = Readonly<{
  publicPages: readonly PublicRouteDocument[]
  privatePaths: readonly string[]
}>

const ENTRY_DOCUMENT = 'index.html'
const NOT_FOUND_DOCUMENT = '404.html'

const ROBOTS_TAG = /<meta name="robots" content="[^"]*" \/>/
const STRUCTURED_DATA =
  /\s*<script type="application\/ld\+json" id="melofuse-structured-data">[\s\S]*?<\/script>/
const OG_URL = /\s*<meta property="og:url" content="[^"]*" \/>/

export function renderRouteDocuments(
  template: string,
  routes: RouteDocuments,
): Map<string, string> {
  const documents = new Map<string, string>()

  for (const page of routes.publicPages) {
    documents.set(fileNameFor(page.path), publicDocument(template, page))
  }

  const unindexed = privateDocument(template)
  for (const path of routes.privatePaths) {
    documents.set(fileNameFor(path), unindexed)
  }
  documents.set(NOT_FOUND_DOCUMENT, unindexed)

  return documents
}

export function routeDocumentsPlugin(routes: RouteDocuments): Plugin {
  return {
    name: 'melofuse-route-documents',
    apply: 'build',
    enforce: 'post',
    generateBundle: {
      order: 'post',
      handler(_options, bundle) {
        const entry = bundle[ENTRY_DOCUMENT]
        if (entry?.type !== 'asset') {
          throw new Error(`${ENTRY_DOCUMENT} is missing from the build output.`)
        }

        const documents = renderRouteDocuments(String(entry.source), routes)
        for (const [fileName, source] of documents) {
          if (fileName === ENTRY_DOCUMENT) {
            entry.source = source
          } else {
            this.emitFile({ type: 'asset', fileName, source })
          }
        }
      },
    },
  }
}

function fileNameFor(path: string): string {
  return path === '/' ? ENTRY_DOCUMENT : `${path.slice(1)}.html`
}

function publicDocument(template: string, page: PublicRouteDocument): string {
  let html = replaceRequired(
    template,
    /<title>[^<]*<\/title>/,
    () => `<title>${escapeHtml(page.title)}</title>`,
  )

  html = setMetaContent(html, 'name', 'description', page.description)
  html = setMetaContent(html, 'property', 'og:title', page.title)
  html = setMetaContent(html, 'property', 'og:description', page.description)
  html = setMetaContent(html, 'property', 'og:url', page.canonical)
  html = setMetaContent(html, 'name', 'twitter:title', page.title)
  html = setMetaContent(html, 'name', 'twitter:description', page.description)

  // Must precede the inline head script, which otherwise creates a second canonical.
  html = replaceRequired(
    html,
    ROBOTS_TAG,
    (tag) =>
      `${tag}\n    <link rel="canonical" href="${escapeHtml(page.canonical)}" />`,
  )

  return page.structuredData
    ? html
    : replaceRequired(html, STRUCTURED_DATA, () => '')
}

function privateDocument(template: string): string {
  let html = replaceRequired(
    template,
    ROBOTS_TAG,
    () => '<meta name="robots" content="noindex, follow" />',
  )

  html = replaceRequired(html, OG_URL, () => '')
  return replaceRequired(html, STRUCTURED_DATA, () => '')
}

function setMetaContent(
  html: string,
  attribute: 'name' | 'property',
  key: string,
  content: string,
): string {
  return replaceRequired(
    html,
    new RegExp(`(<meta\\s+${attribute}="${key}"\\s+content=")[^"]*(")`),
    (_match, before: string, after: string) =>
      `${before}${escapeHtml(content)}${after}`,
  )
}

function replaceRequired(
  html: string,
  pattern: RegExp,
  replacer: (match: string, ...groups: string[]) => string,
): string {
  if (!pattern.test(html)) {
    throw new Error(`Route document template has no match for ${pattern}.`)
  }
  return html.replace(pattern, replacer)
}

function escapeHtml(value: string): string {
  return value
    .replaceAll('&', '&amp;')
    .replaceAll('"', '&quot;')
    .replaceAll('<', '&lt;')
    .replaceAll('>', '&gt;')
}
