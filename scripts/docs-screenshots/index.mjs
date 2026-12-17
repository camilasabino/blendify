import { execFile, spawn } from 'node:child_process'
import { mkdir, mkdtemp, readFile, rm, stat } from 'node:fs/promises'
import { tmpdir } from 'node:os'
import path from 'node:path'
import { fileURLToPath } from 'node:url'
import { promisify } from 'node:util'
import { chromium } from 'playwright'
import {
  AI_REVIEW_ACCESS_KEY,
  AI_REVIEW_SESSION_ID,
  generatedState,
  reviewedState,
} from '../../apps/web/e2e/fixtures/ai-sessions.ts'
import {
  ARTISTS,
  GENRES,
  PREVIEW_ID,
  PROGRESS,
  libraryPlaylists,
  ndjson,
  previewExpiresAt,
  tracks,
} from './data.mjs'
import { ORIGIN, blocked, cover, newIsolatedPage } from './isolation.mjs'

const run = promisify(execFile)
const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '../..')
const webRoot = path.join(root, 'apps/web')
const API = `${ORIGIN}/api`

const DESKTOP = { width: 1280, height: 800 }
const RESULT = { width: 1280, height: 1100 }
const MOBILE = { width: 390, height: 844 }
const HERO = { width: 1600, height: 1000 }
const WEBP_QUALITY = '80'
const MAX_WEBP_BYTES = 100 * 1024
const REFERENCE_NOW = Date.UTC(2026, 11, 12, 18)

const demoUser = { id: 'demo-user', displayName: 'Demo User', imageUrl: null }
const noFilters = { region: null, femaleVocals: false, releaseRange: null, excludeLive: false }
const baseGeneration = {
  version: 2,
  popularity: 'balanced',
  orderMode: 'random',
  exclusions: { artists: [], tracks: [] },
  targetDurationMinutes: null,
}
const AI_PROMPT =
  'About an hour of happy deep cuts from The Lantern Cartel and Mira Vale, 30 songs, nothing from Juniper Static, for a long run'

const termsVersion = async () => {
  const source = await readFile(path.join(root, 'packages/contracts/src/index.ts'), 'utf8')
  const match = /TERMS_VERSION = ['"]([^'"]+)['"]/.exec(source)
  if (!match) {
    throw new Error('TERMS_VERSION not found in packages/contracts')
  }
  return match[1]
}

function parseArgs(argv) {
  const options = { out: path.join(root, 'docs/media'), only: [] }
  for (let i = 0; i < argv.length; i += 1) {
    if (argv[i] === '--out') {
      options.out = path.resolve(argv[(i += 1)])
    } else if (argv[i] === '--only') {
      options.only = argv[(i += 1)].split(',')
    } else {
      throw new Error(`Unknown argument: ${argv[i]}`)
    }
  }
  return options
}

async function startWebServer() {
  const probe = await fetch(ORIGIN).then(
    () => true,
    () => false,
  )
  if (process.env.MELOFUSE_DOCS_SHOTS_USE_EXISTING === '1') {
    if (!probe) {
      throw new Error(
        `${ORIGIN} is not reachable. Start Vite first or unset MELOFUSE_DOCS_SHOTS_USE_EXISTING.`,
      )
    }
    return null
  }
  if (probe) {
    throw new Error(`${ORIGIN} is already in use. Stop it: this script starts its own isolated Vite.`)
  }
  const port = new URL(ORIGIN).port || '5173'
  const vite = spawn(
    path.join(root, 'node_modules/.bin/vite'),
    ['--host', '127.0.0.1', '--port', port, '--strictPort'],
    {
      cwd: webRoot,
      stdio: 'ignore',
      env: { ...process.env, VITE_API_URL: ORIGIN, VITE_AI_CREATION_ENABLED: 'true' },
    },
  )
  for (let attempt = 0; attempt < 60; attempt += 1) {
    if (await fetch(ORIGIN).then(() => true, () => false)) {
      return vite
    }
    await new Promise((resolve) => setTimeout(resolve, 500))
  }
  vite.kill()
  throw new Error('Vite did not start')
}

async function mockSession(page, terms, { user, spotifyAccess = true }) {
  await page.route(`${API}/auth/me`, (route) =>
    route.fulfill({ json: { user, spotifyAccess, terms: { version: terms, accepted: true } } }),
  )
}

async function mockCatalog(page) {
  await page.route(`${API}/genres`, (r) => r.fulfill({ json: { genres: GENRES } }))
  await page.route(`${API}/genres/explore**`, (r) =>
    r.fulfill({ json: { genres: GENRES.slice(4), hasMore: false } }),
  )
  await page.route(`${API}/artists/search**`, (r) => {
    const q = (new URL(r.request().url()).searchParams.get('q') ?? '').toLowerCase()
    const hits = ARTISTS.filter((a) => a.name.toLowerCase().includes(q))
    return r.fulfill({ json: { artists: hits.length ? hits : ARTISTS.slice(0, 3) } })
  })
  await page.route(`${API}/artists/similar**`, (r) =>
    r.fulfill({ json: { artists: ARTISTS.slice(3, 7), hasMore: false } }),
  )
  await page.route(`${API}/tracks/search**`, (r) =>
    r.fulfill({ json: { tracks: tracks(4, ARTISTS.slice(0, 2)) } }),
  )
  await page.route(`${API}/playlists**`, (r) =>
    r.fulfill({ json: { playlists: [], total: 0, limit: 10, offset: 0 } }),
  )
}

function mockPreview(page, kind, playlist) {
  return page.route(`${API}/previews/${kind}`, (route) =>
    route.fulfill({
      status: 200,
      contentType: 'application/x-ndjson',
      body: ndjson([
        PROGRESS,
        { type: 'result', playlist: { previewId: PREVIEW_ID, expiresAt: previewExpiresAt(), playlist } },
      ]),
    }),
  )
}

async function capture(page, file) {
  await page.waitForFunction('document.fonts.status === "loaded"')
  await page.evaluate(() =>
    Promise.all(
      [...document.images].map((img) =>
        img.complete ? null : new Promise((done) => { img.onload = img.onerror = done }),
      ),
    ),
  )
  await page.waitForTimeout(400)
  const overflow = await page.evaluate(
    () => document.documentElement.scrollWidth - document.documentElement.clientWidth,
  )
  if (overflow > 0) {
    throw new Error(`${path.basename(file)} overflows horizontally by ${overflow}px`)
  }
  await page.screenshot({ path: file, animations: 'disabled' })
}

async function scrollToPreview(page, offset = 96) {
  await page.evaluate((top) => {
    const label = [...document.querySelectorAll('p, span, div')].find(
      (node) =>
        node.children.length <= 1 &&
        /^(preview · not saved yet|playlist preview)$/i.test(node.textContent.trim()),
    )
    if (label) {
      window.scrollTo(0, label.getBoundingClientRect().top + window.scrollY - top)
    }
  }, offset)
}

function playlistWith(generation, seeds, name, trackList) {
  return {
    name,
    description: 'Made with Melofuse.',
    generation: { ...baseGeneration, ...generation, filters: noFilters },
    seeds,
    tracks: trackList,
    coverArtwork: { imageUrl: cover(1), spotifyUrl: 'https://open.spotify.com/album/syn-album-1' },
  }
}

function aiState(kind) {
  const state =
    kind === 'review'
      ? reviewedState()
      : generatedState({
          trackCount: 30,
          requestedTrackCount: 30,
          requestedMinutes: 60,
          withArtwork: true,
          transferAvailable: false,
        })
  const seeds = ARTISTS.slice(0, 2)
  state.expiresAt = previewExpiresAt()
  state.intent = {
    ...state.intent,
    artists: seeds.map((a) => a.name),
    excludeArtists: ['Juniper Static'],
    unmetConstraints: [{ category: 'activity', userText: 'for a long run' }],
    mood: 'happy',
    popularity: 'rarities',
    targetTrackCount: 30,
    targetDurationMinutes: 60,
  }
  if (state.execution?.status === 'generated') {
    const list = tracks(30, seeds)
    state.execution.playlist = {
      ...state.execution.playlist,
      name: 'Melofuse · Mix · The Lantern Cartel + Mira Vale',
      description: 'Made with Melofuse from The Lantern Cartel and Mira Vale.',
      seeds: seeds.map((a) => ({ type: 'artist', ...a })),
      tracks: list,
      coverArtwork: { imageUrl: cover(2), spotifyUrl: 'https://open.spotify.com/album/syn-album-2' },
    }
    state.execution.trackCount = list.length
    state.execution.durationMs = list.reduce((total, item) => total + item.durationMs, 0)
    state.execution.unmetConstraints = []
  }
  return state
}

function scenes({ browser, terms }) {
  const open = async (viewport, session, extra) => {
    const { context, page } = await newIsolatedPage(browser, viewport, extra)
    await mockSession(page, terms, session)
    return { context, page }
  }
  const openApp = async (viewport = DESKTOP) => {
    const scene = await open(viewport, { user: demoUser })
    await mockCatalog(scene.page)
    return scene
  }
  const openAi = async (kind, viewport) => {
    const scene = await openApp(viewport)
    const stored = JSON.stringify({
      sessionId: AI_REVIEW_SESSION_ID,
      accessKey: AI_REVIEW_ACCESS_KEY,
      prompt: AI_PROMPT,
      playlistTitle: null,
    })
    await scene.page.addInitScript({
      content: `sessionStorage.setItem('melofuse.aiSession', ${JSON.stringify(stored)})`,
    })
    await scene.page.route(`${API}/ai/sessions/${AI_REVIEW_SESSION_ID}`, (r) =>
      r.fulfill({ json: aiState(kind) }),
    )
    await scene.page.goto(`${ORIGIN}/create/ai?lang=en`)
    return scene
  }
  const finishPreview = async (page) => {
    await page.getByRole('button', { name: 'Create Fuselist' }).click()
    await page.getByText('Fuselist · not saved yet').waitFor()
    await scrollToPreview(page)
  }
  const landing = () => async (page) => {
    await page.goto(`${ORIGIN}/?lang=en`)
    await page.getByRole('heading', { level: 1 }).waitFor()
  }

  return {
    landing: {
      open: () => open(DESKTOP, { user: null, spotifyAccess: false }),
      prepare: landing(),
    },
    'mobile-landing': {
      open: () => open(MOBILE, { user: null, spotifyAccess: false }, { isMobile: true, hasTouch: true }),
      prepare: landing(),
    },
    'mix-artists': {
      open: () => openApp(RESULT),
      async prepare(page) {
        const seeds = ARTISTS.slice(0, 3)
        await mockPreview(page, 'mix', {
          name: 'Melofuse · Mix · The Lantern Cartel + Mira Vale + Northern Arcade',
          description: 'Made with Melofuse.',
          generation: { ...baseGeneration, kind: 'artist_mix', tracksPerSeed: 10, seeds, filters: noFilters },
          seeds: seeds.map((a) => ({ type: 'artist', ...a })),
          tracks: tracks(30, seeds),
          coverArtwork: { imageUrl: cover(0), spotifyUrl: 'https://open.spotify.com/album/syn-album-0' },
        })
        await page.goto(`${ORIGIN}/create/mix?lang=en`)
        for (const artist of seeds) {
          await page.getByRole('combobox').fill(artist.name)
          await page.getByRole('option', { name: artist.name }).click()
        }
        await finishPreview(page)
      },
    },
    'mix-genres': {
      open: () => openApp(RESULT),
      async prepare(page) {
        const genres = [GENRES[0], GENRES[6], GENRES[2]]
        await mockPreview(page, 'mix', {
          name: 'Melofuse · Mix · Indie Rock + Dream Pop + Synthwave',
          description: 'Made with Melofuse.',
          generation: { ...baseGeneration, kind: 'genre_mix', tracksPerSeed: 10, seeds: genres, filters: noFilters },
          seeds: genres.map((g) => ({ type: 'genre', id: g.id, name: g.name })),
          tracks: tracks(30, ARTISTS.slice(2, 7)),
          coverArtwork: { imageUrl: cover(3), spotifyUrl: 'https://open.spotify.com/album/syn-album-3' },
        })
        await page.goto(`${ORIGIN}/create/mix?lang=en`)
        await page.getByRole('group', { name: 'Artists or genres' }).getByText('Genres', { exact: true }).click()
        for (const genre of genres) {
          await page.getByRole('button', { name: genre.name, exact: true }).click()
        }
        await finishPreview(page)
      },
    },
    'discover-artist': {
      open: () => openApp(RESULT),
      async prepare(page) {
        const artist = ARTISTS[4]
        await mockPreview(
          page,
          'discover',
          playlistWith(
            { kind: 'discover_artist', targetTrackCount: 25, seed: artist },
            [{ type: 'artist', ...artist }],
            'Melofuse · Discover · Echo Meridian',
            tracks(25, ARTISTS.slice(0, 5)),
          ),
        )
        await page.goto(`${ORIGIN}/create/discover?lang=en`)
        await page.getByRole('combobox').fill('echo')
        await page.getByRole('option', { name: artist.name }).click()
        await finishPreview(page)
      },
    },
    'discover-track': {
      open: () => openApp(RESULT),
      async prepare(page) {
        const [song] = tracks(1, ARTISTS.slice(0, 2))
        const seed = {
          id: song.id,
          name: song.name,
          artistId: song.artistId,
          artistName: song.artistName,
          albumImageUrl: song.albumImageUrl,
        }
        await mockPreview(
          page,
          'discover',
          playlistWith(
            { kind: 'discover_track', targetTrackCount: 25, seed },
            [{ type: 'track', ...seed }],
            `Melofuse · Discover · ${song.name}`,
            tracks(25, ARTISTS.slice(0, 5)),
          ),
        )
        await page.goto(`${ORIGIN}/create/discover?lang=en`)
        await page.getByRole('radio', { name: 'Song', exact: true }).check({ force: true })
        await page.getByRole('combobox').fill('glass')
        await page.getByRole('option', { name: new RegExp(song.name) }).first().click()
        await finishPreview(page)
      },
    },
    'create-home': {
      open: () => openApp(DESKTOP),
      async prepare(page) {
        await page.goto(`${ORIGIN}/create?lang=en`)
        await page.getByRole('heading', { level: 1 }).waitFor()
        await page.getByRole('link', { name: /Mix/i }).first().waitFor()
      },
    },
    'create-with-ai-review': {
      open: () => openAi('review', DESKTOP),
      prepare: (page) => page.getByRole('button', { name: 'Create Fuselist' }).waitFor(),
    },
    'create-with-ai-result': {
      open: () => openAi('result', RESULT),
      async prepare(page) {
        await page.getByRole('tab', { name: 'Listen here' }).waitFor()
        await page.getByText('Glass Harbour').first().waitFor()
        await scrollToPreview(page, 50)
      },
    },
    'playlist-preview': {
      open: () => openApp(RESULT),
      async prepare(page) {
        const seeds = ARTISTS.slice(0, 2)
        await mockPreview(page, 'mix', {
          name: 'Melofuse · Mix · The Lantern Cartel + Mira Vale',
          description: 'Made with Melofuse.',
          generation: {
            ...baseGeneration,
            kind: 'artist_mix',
            tracksPerSeed: 12,
            seeds,
            filters: noFilters,
          },
          seeds: seeds.map((a) => ({ type: 'artist', ...a })),
          tracks: tracks(24, seeds),
          coverArtwork: {
            imageUrl: cover(1),
            spotifyUrl: 'https://open.spotify.com/album/syn-album-1',
          },
        })
        await page.route(`${API}/player/devices`, (r) =>
          r.fulfill({
            json: {
              devices: [
                {
                  id: 'dev-docs-1',
                  name: 'Demo Speaker',
                  type: 'Speaker',
                  isActive: true,
                  volumePercent: 40,
                },
              ],
            },
          }),
        )
        await page.goto(`${ORIGIN}/create/mix?lang=en`)
        for (const artist of seeds) {
          await page.getByRole('combobox').fill(artist.name)
          await page.getByRole('option', { name: artist.name }).click()
        }
        await finishPreview(page)
        await page.getByRole('tab', { name: 'Listen here' }).waitFor()
        await page.getByRole('tab', { name: 'Play on a device' }).click()
        await page.getByRole('button', { name: 'Play all' }).waitFor()
      },
    },
    library: {
      open: openApp,
      async prepare(page) {
        const playlists = libraryPlaylists(REFERENCE_NOW)
        await page.route(`${API}/playlists/availability`, (r) =>
          r.fulfill({
            json: {
              completed: true,
              checkedCount: playlists.length,
              availableCount: playlists.filter((p) => p.publication.state === 'available')
                .length,
              absentCount: playlists.filter((p) => p.publication.state === 'absent')
                .length,
              notFoundCount: 0,
              unchangedCount: playlists.filter((p) => p.publication.state === 'unknown')
                .length,
              error: null,
            },
          }),
        )
        await page.route(`${API}/playlists/covers**`, (r) =>
          r.fulfill({
            json: {
              covers: Object.fromEntries(
                playlists.filter((p) => p.hasCover).map((p, i) => [p.id, cover(i)]),
              ),
            },
          }),
        )
        await page.route(/\/api\/playlists(\?.*)?$/, (r) =>
          r.fulfill({ json: { playlists, total: playlists.length, limit: 10, offset: 0 } }),
        )
        await page.goto(`${ORIGIN}/library?lang=en`)
        await page.getByText('Late night synthwave').first().waitFor()
      },
    },
    stats: {
      open: openApp,
      async prepare(page) {
        const ranked = (items, prefix, step) =>
          items.map((item, i) => ({
            seedKey: `${prefix}:${item.id}`,
            name: item.name,
            useCount: step - i,
            lastUsedAt: '2026-12-10T18:00:00.000Z',
          }))
        const topArtists = ranked(ARTISTS.slice(0, 6), 'artist', 9)
        await page.route(`${API}/stats`, (r) =>
          r.fulfill({
            json: {
              artistMixCount: 14,
              genreMixCount: 8,
              uniqueArtists: 23,
              uniqueGenres: 11,
              topArtists,
              topGenres: ranked(GENRES.slice(0, 5), 'genre', 7),
            },
          }),
        )
        await page.route(`${API}/stats/artist-images`, (r) =>
          r.fulfill({
            json: {
              images: Object.fromEntries(ARTISTS.map((a) => [`artist:${a.id}`, a.imageUrl])),
              urls: {},
            },
          }),
        )
        await page.goto(`${ORIGIN}/stats?lang=en`)
        await page.getByText(topArtists[0].name).first().waitFor()
      },
    },
  }
}

async function toWebp(png, webp) {
  await run('cwebp', ['-quiet', '-q', WEBP_QUALITY, '-m', '6', '-sharp_yuv', png, '-o', webp])
}

async function renderHero(browser, landingPng, heroPng) {
  const uri = `data:image/png;base64,${(await readFile(landingPng)).toString('base64')}`
  const context = await browser.newContext({ viewport: HERO, deviceScaleFactor: 1 })
  await context.route('**/*', (route) =>
    route.request().url().startsWith('data:') ? route.continue() : route.abort(),
  )
  const page = await context.newPage()
  await page.setContent(
    `<style>html,body{margin:0;height:100%}body{display:flex;align-items:center;justify-content:center;background:radial-gradient(1200px 700px at 20% 10%,#e8a83855,transparent 60%),radial-gradient(900px 600px at 90% 100%,#8a5a1a66,transparent 60%),linear-gradient(135deg,#17120a,#0b0b0b 60%,#1d1608)}img{width:1360px;border-radius:20px;box-shadow:0 40px 90px rgba(0,0,0,.65),0 0 0 1px rgba(232,168,56,.25)}</style><img src="${uri}">`,
  )
  await page.waitForFunction('document.images[0].complete')
  await page.screenshot({ path: heroPng })
  await context.close()
}

const options = parseArgs(process.argv.slice(2))
await mkdir(options.out, { recursive: true })
const work = await mkdtemp(path.join(tmpdir(), 'melofuse-docs-shots-'))
const terms = await termsVersion()
const vite = await startWebServer()
const browser = await chromium.launch()

try {
  const all = scenes({ browser, terms })
  const names = options.only.length ? options.only : Object.keys(all)
  for (const name of names) {
    if (!all[name]) {
      throw new Error(`Unknown screenshot: ${name}. Available: ${Object.keys(all).join(', ')}`)
    }
    const { context, page } = await all[name].open()
    await all[name].prepare(page)
    const png = path.join(work, `${name}.png`)
    await capture(page, png)
    await context.close()

    let source = png
    if (name === 'landing') {
      source = path.join(work, 'landing-hero.png')
      await renderHero(browser, png, source)
    }
    const webp = path.join(options.out, `${name}.webp`)
    await toWebp(source, webp)
    const { size } = await stat(webp)
    if (size > MAX_WEBP_BYTES) {
      throw new Error(`${name}.webp is ${size} bytes (limit ${MAX_WEBP_BYTES})`)
    }
    console.log(`${name}.webp ${size} bytes`)
  }
  if (blocked.length > 0) {
    console.log('Blocked non-local requests:', blocked)
  } else {
    console.log('No non-local requests were attempted.')
  }
} finally {
  await browser.close()
  vite?.kill()
  await rm(work, { recursive: true, force: true })
}
