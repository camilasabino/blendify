import { clsx, type ClassValue } from 'clsx'
import { extendTailwindMerge } from 'tailwind-merge'

const twMerge = extendTailwindMerge({
  extend: {
    theme: {
      text: ['display', 'headline', 'title', 'heading', 'lede', 'body', 'control', 'label', 'caption'],
      radius: ['art', 'control', 'card', 'panel', 'feature'],
      shadow: ['panel', 'popover', 'accent', 'segment'],
    },
  },
})

export function cn(...inputs: ClassValue[]) {
  return twMerge(clsx(inputs))
}

export const focusRing =
  'focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-focus'

export const pageGutter = 'mx-auto w-full max-w-4xl px-4 sm:px-6'

export const shellGutter = 'mx-auto w-full max-w-310 px-4.5 sm:px-6 lg:px-10'

export const fieldFocus =
  'focus-visible:border-focus focus-visible:outline-none focus-visible:ring-3 focus-visible:ring-focus-soft aria-invalid:not-focus-visible:border-danger-line'

export const focusWithinRing =
  'has-[:focus-visible]:outline-2 has-[:focus-visible]:outline-offset-2 has-[:focus-visible]:outline-focus'

export function formatDuration(ms: number): string {
  if (!Number.isFinite(ms) || ms <= 0) {
    return '0:00'
  }
  const totalSeconds = Math.round(ms / 1000)
  const hours = Math.floor(totalSeconds / 3600)
  const minutes = Math.floor((totalSeconds % 3600) / 60)
  const seconds = totalSeconds % 60
  if (hours > 0) {
    return `${hours}:${String(minutes).padStart(2, '0')}:${String(seconds).padStart(2, '0')}`
  }
  return `${minutes}:${String(seconds).padStart(2, '0')}`
}

export function formatListeningTime(ms: number): string {
  const totalMinutes =
    Number.isFinite(ms) && ms > 0 ? Math.max(1, Math.round(ms / 60_000)) : 0
  const hours = Math.floor(totalMinutes / 60)
  const minutes = totalMinutes % 60
  if (hours === 0) {
    return `${totalMinutes} min`
  }
  return minutes === 0 ? `${hours} h` : `${hours} h ${minutes} min`
}

export function formatShortDate(
  iso: string,
  locale?: string,
  now: Date = new Date(),
): string {
  const date = new Date(iso)
  if (Number.isNaN(date.getTime())) {
    return '—'
  }
  const localeTag = locale === 'pt' ? 'pt-BR' : locale
  const sameYear = date.getFullYear() === now.getFullYear()
  return new Intl.DateTimeFormat(localeTag ?? undefined, {
    month: 'short',
    day: 'numeric',
    ...(sameYear ? {} : { year: 'numeric' }),
  }).format(date)
}

const LETTER_OR_NUMBER = /[\p{L}\p{N}]/u
const FOLDABLE_ACCENTS =
  /(?<!\p{Script=Cyrillic}[\u0300-\u036f]*)[\u0300-\u036f]+/gu
const VARIATION_SELECTORS = /\p{Variation_Selector}+/gu
const WORD_SEPARATORS = /(?:[^\p{L}\p{N}\p{Mn}\p{Mc}]|[\u02b0-\u02ff])+/gu
const SYMBOL_KEY_IGNORED = /[\s\p{M}\p{Cf}]+/gu

export function normalizeArtistName(name: string): string {
  const decomposed = name.normalize('NFKD').toLowerCase()
  if (!LETTER_OR_NUMBER.test(decomposed)) {
    return decomposed.replace(SYMBOL_KEY_IGNORED, '')
  }

  return decomposed
    .replace(FOLDABLE_ACCENTS, '')
    .replace(VARIATION_SELECTORS, '')
    .replaceAll('&', 'and')
    .normalize('NFC')
    .replace(WORD_SEPARATORS, ' ')
    .trim()
}

export async function copyToClipboard(text: string): Promise<boolean> {
  try {
    await navigator.clipboard.writeText(text)
    return true
  } catch {
    return false
  }
}

export const PLAYLIST_TRACK_CAP = 50

export function maxTracksPerArtist(artistCount: number): number {
  if (artistCount <= 0) {
    return PLAYLIST_TRACK_CAP
  }
  return Math.floor(PLAYLIST_TRACK_CAP / artistCount)
}

export function maxTracksPerGenre(genreCount: number): number {
  if (genreCount <= 0) {
    return PLAYLIST_TRACK_CAP
  }
  return Math.floor(PLAYLIST_TRACK_CAP / genreCount)
}

export function estimateTrackCount(
  seedCount: number,
  tracksPerSeed: number,
  cap = PLAYLIST_TRACK_CAP,
): { total: number; capped: boolean } {
  const raw = Math.max(0, seedCount) * Math.max(0, tracksPerSeed)
  return { total: Math.min(raw, cap), capped: raw > cap }
}

export function formatDateTime(iso: string, locale?: string): string {
  const date = new Date(iso)
  if (Number.isNaN(date.getTime())) {
    return '—'
  }
  const localeTag = locale === 'pt' ? 'pt-BR' : locale
  return new Intl.DateTimeFormat(localeTag ?? undefined, {
    month: 'short',
    day: 'numeric',
    hour: '2-digit',
    minute: '2-digit',
  }).format(date)
}

export function toSafeHttpsUrl(value: string | null | undefined): string | null {
  if (!value) {
    return null
  }
  try {
    const url = new URL(value)
    return url.protocol === 'https:' ? url.href : null
  } catch {
    return null
  }
}

export function toSpotifyUrl(value: string | null | undefined): string | null {
  const safe = toSafeHttpsUrl(value)
  if (!safe) {
    return null
  }
  return new URL(safe).hostname === 'open.spotify.com' ? safe : null
}

export function formatCreditedArtists(track: {
  artistName: string
  artists?: { name: string }[]
}): string {
  const names = track.artists?.map((artist) => artist.name) ?? []
  return names.length > 0 ? names.join(', ') : track.artistName
}
