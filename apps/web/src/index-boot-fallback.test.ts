import { createRoot } from 'react-dom/client'
import { act } from 'react'
import html from '../index.html?raw'
import { en } from '@/i18n/locales/en'
import { es } from '@/i18n/locales/es'
import { pt } from '@/i18n/locales/pt'

const bootScript = [...html.matchAll(/<script>([\s\S]*?)<\/script>/g)]
  .map((match) => match[1])
  .find((source) => source.includes('WATCHDOG_MS'))!

function runBootScript() {
  new Function(bootScript)()
}

function failEntryScript() {
  const script = document.createElement('script')
  script.type = 'module'
  document.head.append(script)
  script.dispatchEvent(new Event('error'))
  script.remove()
}

beforeEach(() => {
  document.body.innerHTML = '<div id="root"></div>'
  localStorage.clear()
})

afterEach(() => {
  vi.useRealTimers()
  document.body.innerHTML = ''
})

describe('boot failure fallback in index.html', () => {
  it('shows a Melofuse screen when the entry script cannot load', () => {
    runBootScript()

    failEntryScript()

    const root = document.getElementById('root')!
    expect(root.textContent).toContain('We couldn’t show this page')
    expect(root.querySelector('button')?.textContent).toBe('Reload page')
  })

  it('speaks the stored language', () => {
    localStorage.setItem('melofuse.locale', 'es')
    runBootScript()

    failEntryScript()

    expect(document.getElementById('root')!.textContent).toContain(
      'No pudimos mostrar esta página',
    )
  })

  it('appears when nothing has mounted after the watchdog delay', () => {
    vi.useFakeTimers()
    runBootScript()

    vi.advanceTimersByTime(10_000)

    expect(document.getElementById('root')!.textContent).toContain(
      'We couldn’t show this page',
    )
  })

  it('stays out of the way once the app has mounted', () => {
    vi.useFakeTimers()
    runBootScript()
    document.getElementById('root')!.innerHTML = '<p>Melofuse is running</p>'

    failEntryScript()
    vi.advanceTimersByTime(10_000)

    expect(document.getElementById('root')!.textContent).toBe('Melofuse is running')
  })

  it('gives way to the app when it finally mounts after the watchdog fired', () => {
    vi.useFakeTimers()
    runBootScript()
    vi.advanceTimersByTime(10_000)
    const root = document.getElementById('root')!
    expect(root.querySelector('[role="alert"]')).not.toBeNull()

    act(() => {
      createRoot(root).render('Melofuse is running')
    })

    expect(root.textContent).toBe('Melofuse is running')
    expect(root.querySelector('[role="alert"]')).toBeNull()
    expect(root.querySelector('button')).toBeNull()
    failEntryScript()
    vi.advanceTimersByTime(60_000)
    expect(root.textContent).toBe('Melofuse is running')
  })

  it('uses the same words as the app’s own recovery screen', () => {
    for (const [locale, messages] of [
      ['en', en],
      ['es', es],
      ['pt', pt],
    ] as const) {
      expect(bootScript, locale).toContain(messages['recovery.unexpected.title'])
      expect(bootScript, locale).toContain(messages['recovery.fatal.body'])
      expect(bootScript, locale).toContain(messages['recovery.reload'])
    }
  })
})
