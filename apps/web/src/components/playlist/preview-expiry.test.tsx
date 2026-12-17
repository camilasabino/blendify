import { act, render, screen } from '@testing-library/react'
import { useLocaleStore } from '@/i18n/use-locale'
import { PreviewExpiry } from './preview-expiry'

const NOW = new Date('2026-01-01T12:00:00.000Z')
const SECOND_MS = 1_000
const MINUTE_MS = 60 * SECOND_MS

function inMs(ms: number): string {
  return new Date(NOW.getTime() + ms).toISOString()
}

function advance(ms: number) {
  act(() => {
    vi.advanceTimersByTime(ms)
  })
}

beforeEach(() => {
  vi.useFakeTimers({ toFake: ['setTimeout', 'clearTimeout', 'Date'] })
  vi.setSystemTime(NOW)
  useLocaleStore.getState().setLocale('en')
})

afterEach(() => {
  useLocaleStore.getState().setLocale('en')
  vi.useRealTimers()
})

describe('PreviewExpiry', () => {
  it('derives the minutes from expiresAt instead of a fixed lifetime', () => {
    render(<PreviewExpiry expiresAt={inMs(17 * MINUTE_MS)} />)

    expect(screen.getByText('Expires in 17 min')).toBeVisible()
  })

  it('changes the text only when a minute boundary is crossed', () => {
    render(<PreviewExpiry expiresAt={inMs(10 * MINUTE_MS + 30 * SECOND_MS)} />)
    expect(screen.getByText('Expires in 11 min')).toBeVisible()

    advance(29 * SECOND_MS)
    expect(screen.getByText('Expires in 11 min')).toBeVisible()
    expect(vi.getTimerCount()).toBe(1)

    advance(SECOND_MS)
    expect(screen.getByText('Expires in 10 min')).toBeVisible()
  })

  it('becomes more prominent at five minutes or less', () => {
    render(<PreviewExpiry expiresAt={inMs(6 * MINUTE_MS)} />)
    expect(screen.getByText('Expires in 6 min')).not.toHaveAttribute(
      'data-expiring-soon',
    )

    advance(MINUTE_MS)

    expect(screen.getByText('Expires in 5 min')).toHaveAttribute(
      'data-expiring-soon',
    )
  })

  it('names the last minute and then the expiry, and stops scheduling', () => {
    render(<PreviewExpiry expiresAt={inMs(2 * MINUTE_MS)} />)

    advance(MINUTE_MS)
    expect(screen.getByText('Expires in less than a minute')).toBeVisible()

    advance(MINUTE_MS)
    expect(
      screen.getAllByText(
        'This Fuselist has expired. Create a new one to continue.',
      ),
    ).not.toHaveLength(0)
    expect(vi.getTimerCount()).toBe(0)
  })

  it('keeps minute updates out of the live region and announces only the expiry', () => {
    render(<PreviewExpiry expiresAt={inMs(3 * MINUTE_MS)} />)
    const liveRegion = screen.getByRole('status')

    expect(liveRegion).toBeEmptyDOMElement()
    expect(
      screen.getByText('Expires in 3 min').closest('[aria-live], output'),
    ).toBeNull()

    advance(2 * MINUTE_MS)
    expect(liveRegion).toBeEmptyDOMElement()

    advance(MINUTE_MS)
    expect(liveRegion).toHaveTextContent('This Fuselist has expired.')
  })

  it.each([
    ['visibilitychange', document],
    ['focus', window],
    ['pageshow', window],
  ])('recalculates on %s after the clock jumped without timers firing', (event, target) => {
    render(<PreviewExpiry expiresAt={inMs(25 * MINUTE_MS)} />)

    vi.setSystemTime(new Date(NOW.getTime() + 21 * MINUTE_MS))
    expect(screen.getByText('Expires in 25 min')).toBeVisible()

    act(() => {
      target.dispatchEvent(new Event(event))
    })

    expect(screen.getByText('Expires in 4 min')).toBeVisible()
  })

  it('does not restart when mounted again for the same expiresAt', () => {
    const expiresAt = inMs(30 * MINUTE_MS)
    const first = render(<PreviewExpiry expiresAt={expiresAt} />)
    first.unmount()

    advance(12 * MINUTE_MS)
    render(<PreviewExpiry expiresAt={expiresAt} />)

    expect(screen.getByText('Expires in 18 min')).toBeVisible()
  })

  it('renders nothing for a date it cannot read', () => {
    const { container } = render(<PreviewExpiry expiresAt="" />)

    expect(container).toBeEmptyDOMElement()
  })

  it.each([
    ['es', 'Expira en 8 min'],
    ['pt', 'Expira em 8 min'],
  ] as const)('is localized in %s', (locale, message) => {
    useLocaleStore.getState().setLocale(locale)

    render(<PreviewExpiry expiresAt={inMs(8 * MINUTE_MS)} />)

    expect(screen.getByText(message)).toBeVisible()
  })
})
