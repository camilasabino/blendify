import { useEffect, useId, type KeyboardEvent } from 'react'
import { Check, ChevronDown, Globe } from 'lucide-react'
import { usePopover, popoverSurfaceClass } from '@/hooks/use-popover'
import { useLocaleStore } from '@/i18n/use-locale'
import { useT } from '@/i18n/use-t'
import { cn, focusRing } from '@/lib/utils'
import { LOCALES, type Locale } from '@/i18n/messages'

const LOCALE_CODE_KEY = {
  en: 'lang.en',
  es: 'lang.es',
  pt: 'lang.pt',
} as const

const LOCALE_NAME_KEY = {
  en: 'lang.enName',
  es: 'lang.esName',
  pt: 'lang.ptName',
} as const

const LOCALE_TAG: Record<Locale, string> = {
  en: 'en',
  es: 'es',
  pt: 'pt-BR',
}

type LanguageSwitcherProps = Readonly<{
  className?: string
}>

export function LanguageSwitcher({ className }: LanguageSwitcherProps) {
  const locale = useLocaleStore((s) => s.locale)
  const setLocale = useLocaleStore((s) => s.setLocale)
  const t = useT()
  const menuId = useId()
  const popover = usePopover<HTMLUListElement>({ align: 'end' })
  const { open, focusItem } = popover

  useEffect(() => {
    if (open) {
      focusItem('selected')
    }
  }, [open, focusItem])

  function onTriggerKeyDown(event: KeyboardEvent<HTMLButtonElement>) {
    if (event.key !== 'ArrowDown' && event.key !== 'ArrowUp') {
      return
    }
    event.preventDefault()
    if (open) {
      focusItem(event.key === 'ArrowUp' ? 'last' : 'first')
    } else {
      popover.setOpen(true)
    }
  }

  function select(code: Locale) {
    setLocale(code)
    popover.close(true)
  }

  return (
    <div
      ref={popover.rootRef}
      className={cn('relative inline-flex', className)}
    >
      <button
        ref={popover.triggerRef}
        type="button"
        aria-haspopup="menu"
        aria-expanded={open}
        aria-controls={open ? menuId : undefined}
        aria-label={`${t('lang.label')}: ${t(LOCALE_CODE_KEY[locale])} (${t(LOCALE_NAME_KEY[locale])})`}
        title={t('lang.label')}
        onClick={popover.toggle}
        onKeyDown={onTriggerKeyDown}
        className={cn(
          'inline-flex h-10 min-w-10 items-center justify-center gap-1.5 rounded-full px-2.5 type-control text-ink-secondary transition-colors hover:bg-hover hover:text-ink',
          open && 'bg-hover text-ink',
          focusRing,
        )}
      >
        <Globe aria-hidden className="size-4.5 shrink-0" />
        <span className="max-sm:sr-only">{t(LOCALE_CODE_KEY[locale])}</span>
        <ChevronDown
          aria-hidden
          className={cn(
            'size-3.5 text-ink-muted transition-transform max-sm:hidden motion-reduce:transition-none',
            open && 'rotate-180',
          )}
        />
      </button>

      {open ? (
        <ul
          ref={popover.panelRef}
          id={menuId}
          role="menu"
          aria-label={t('lang.label')}
          data-popover-panel
          data-placement={popover.placement}
          style={popover.panelStyle}
          onKeyDown={popover.onPanelKeyDown}
          className={cn(
            popoverSurfaceClass,
            'w-max min-w-44 rounded-card py-1',
          )}
        >
          {LOCALES.map((code) => {
            const selected = code === locale
            return (
              <li key={code} role="none">
                <button
                  type="button"
                  role="menuitemradio"
                  aria-checked={selected}
                  tabIndex={-1}
                  lang={LOCALE_TAG[code]}
                  data-popover-item
                  onClick={() => select(code)}
                  className={cn(
                    'flex min-h-11 w-full items-center gap-2.5 px-3 py-2 text-left type-control transition-colors hover:bg-hover focus-visible:bg-hover focus-visible:outline-2 focus-visible:-outline-offset-2 focus-visible:outline-focus',
                    selected ? 'text-accent-fg' : 'text-ink',
                  )}
                >
                  <span className="flex-1">{t(LOCALE_NAME_KEY[code])}</span>
                  <Check
                    aria-hidden
                    className={cn('size-3.5', !selected && 'invisible')}
                  />
                </button>
              </li>
            )
          })}
        </ul>
      ) : null}
    </div>
  )
}
