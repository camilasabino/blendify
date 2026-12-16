import { describe, expect, it, vi } from 'vitest'
import {
  cn,
  copyToClipboard,
  estimateTrackCount,
  formatDuration,
  formatListeningTime,
  formatShortDate,
  maxTracksPerArtist,
  maxTracksPerGenre,
  normalizeArtistName,
} from '@/lib/utils'

describe('cn', () => {
  it('merges tailwind classes without conflicts', () => {
    expect(cn('px-2 py-1', 'px-4')).toBe('py-1 px-4')
  })

  it('keeps design-token type sizes apart from text colors', () => {
    expect(cn('type-control', 'text-ink')).toBe('type-control text-ink')
    expect(cn('text-sm', 'text-caption')).toBe('text-caption')
  })

  it('resolves design-token radii and shadows against their own groups', () => {
    expect(cn('rounded-control', 'rounded-full')).toBe('rounded-full')
    expect(cn('shadow-accent', 'shadow-none')).toBe('shadow-none')
  })
})

describe('track limits', () => {
  it('divides the 50-track cap by artist count', () => {
    expect(maxTracksPerArtist(0)).toBe(50)
    expect(maxTracksPerArtist(1)).toBe(50)
    expect(maxTracksPerArtist(2)).toBe(25)
    expect(maxTracksPerArtist(8)).toBe(6)
    expect(maxTracksPerArtist(12)).toBe(4)
  })

  it('divides the 50-track cap by genre count', () => {
    expect(maxTracksPerGenre(0)).toBe(50)
    expect(maxTracksPerGenre(1)).toBe(50)
    expect(maxTracksPerGenre(2)).toBe(25)
    expect(maxTracksPerGenre(4)).toBe(12)
  })
})

describe('estimateTrackCount', () => {
  it('multiplies artists by tracks per artist', () => {
    expect(estimateTrackCount(10, 5)).toEqual({ total: 50, capped: false })
  })

  it('caps at 50 and flags when exceeded', () => {
    expect(estimateTrackCount(25, 10)).toEqual({ total: 50, capped: true })
  })
})

describe('formatDuration', () => {
  it('formats milliseconds as m:ss', () => {
    expect(formatDuration(125_000)).toBe('2:05')
  })

  it('formats long durations with hours', () => {
    expect(formatDuration(3_661_000)).toBe('1:01:01')
  })

  it('returns 0:00 for invalid durations', () => {
    expect(formatDuration(0)).toBe('0:00')
    expect(formatDuration(Number.NaN)).toBe('0:00')
  })
})

describe('normalizeArtistName across scripts', () => {
  it.each([
    ['Кино', 'Алиса'],
    ['坂本龍一', '久石譲'],
    ['새소년', '혁오'],
    ['!!!', '???'],
    ['Мой', 'Мои'],
    ['DJ Кино', 'DJ Алиса'],
  ])('keeps %s and %s distinct', (left, right) => {
    expect(normalizeArtistName(left)).not.toBe('')
    expect(normalizeArtistName(right)).not.toBe('')
    expect(normalizeArtistName(left)).not.toBe(normalizeArtistName(right))
  })

  it.each([
    ['КИНО', 'кино'],
    ['새소년', '새소년'.normalize('NFD')],
    ['ｱｲﾄﾞﾙ', 'アイドル'],
    ['Sigur Rós', 'Sigur Ros'],
    ['Guns Nʼ Roses', "Guns N' Roses"],
  ])('treats %s and %s as the same name', (left, right) => {
    expect(normalizeArtistName(left)).toBe(normalizeArtistName(right))
  })
})

describe('normalizeArtistName', () => {
  it('normalizes accents, ampersands, and punctuation', () => {
    expect(normalizeArtistName('Björk & Friends!')).toBe('bjork and friends')
  })
})

describe('copyToClipboard', () => {
  it('returns true when clipboard write succeeds', async () => {
    Object.defineProperty(navigator, 'clipboard', {
      configurable: true,
      value: { writeText: vi.fn().mockResolvedValue(undefined) },
    })
    await expect(copyToClipboard('hi')).resolves.toBe(true)
  })

  it('returns false when clipboard write fails', async () => {
    Object.defineProperty(navigator, 'clipboard', {
      configurable: true,
      value: { writeText: vi.fn().mockRejectedValue(new Error('denied')) },
    })
    await expect(copyToClipboard('hi')).resolves.toBe(false)
  })
})

describe('formatListeningTime', () => {
  it('rounds to whole minutes', () => {
    expect(formatListeningTime(0)).toBe('0 min')
    expect(formatListeningTime(20_000)).toBe('1 min')
    expect(formatListeningTime(40 * 60_000 + 20_000)).toBe('40 min')
  })

  it('switches to hours past sixty minutes', () => {
    expect(formatListeningTime(60 * 60_000)).toBe('1 h')
    expect(formatListeningTime(125 * 60_000)).toBe('2 h 5 min')
  })
})

describe('formatShortDate', () => {
  const now = new Date('2026-09-23T12:00:00Z')

  it('omits the year for dates in the current year', () => {
    expect(formatShortDate('2026-09-20T12:00:00Z', 'en', now)).toBe('Sep 20')
  })

  it('keeps the year for older dates', () => {
    expect(formatShortDate('2025-01-05T12:00:00Z', 'en', now)).toBe(
      'Jan 5, 2025',
    )
  })

  it('returns a dash for invalid dates', () => {
    expect(formatShortDate('nope', 'en', now)).toBe('—')
  })
})
