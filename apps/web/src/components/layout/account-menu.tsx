import { useEffect, useId, useState, type KeyboardEvent } from 'react'
import { LogOut, Music2, Trash2 } from 'lucide-react'
import { SpotifyIcon } from '@/components/brand/spotify-mark'
import { SwitchIndicator } from '@/components/ui/switch'
import { usePopover, popoverSurfaceClass } from '@/hooks/use-popover'
import { useT } from '@/i18n/use-t'
import {
  readPersistToLibraryPreference,
  writePersistToLibraryPreference,
} from '@/lib/persist-to-library-preference'
import { cn, focusRing } from '@/lib/utils'

type AccountMenuProps = Readonly<{
  displayName?: string
  imageUrl?: string | null
  showPreferences?: boolean
  onLogOut: () => void
  onDeleteAccount: () => void
}>

const menuItemClass =
  'flex min-h-11 w-full items-center gap-3 px-4 py-2 text-left text-control transition-colors hover:bg-hover focus-visible:bg-hover focus-visible:outline-2 focus-visible:-outline-offset-2 focus-visible:outline-focus'

function initialsOf(displayName: string | undefined): string | null {
  const words = displayName?.trim().split(/\s+/).filter(Boolean) ?? []
  if (words.length === 0) {
    return null
  }
  const letters = words.length === 1 ? [words[0]] : [words[0], words[1]]
  return letters
    .map((word) => Array.from(word)[0])
    .join('')
    .toLocaleUpperCase()
}

export function AccountMenu({
  displayName,
  imageUrl,
  showPreferences = true,
  onLogOut,
  onDeleteAccount,
}: AccountMenuProps) {
  const t = useT()
  const menuId = useId()
  const preferencesId = useId()
  const popover = usePopover<HTMLDivElement>({ align: 'end' })
  const { open, focusItem } = popover
  const [persistToLibrary, setPersistToLibrary] = useState(() =>
    readPersistToLibraryPreference(),
  )
  const label = displayName
    ? `${t('nav.account')}: ${displayName}`
    : t('nav.account')
  const initials = initialsOf(displayName)

  useEffect(() => {
    if (open) {
      setPersistToLibrary(readPersistToLibraryPreference())
      focusItem('first')
    }
  }, [open, focusItem])

  function onTriggerKeyDown(event: KeyboardEvent<HTMLButtonElement>) {
    if (event.key !== 'ArrowDown' && event.key !== 'ArrowUp') {
      return
    }
    event.preventDefault()
    if (open) {
      focusItem(event.key === 'ArrowUp' ? 'last' : 'first')
    }
    else {
      popover.setOpen(true)
    }
  }

  function togglePersistToLibrary() {
    const next = !persistToLibrary
    setPersistToLibrary(next)
    writePersistToLibraryPreference(next)
  }

  function logOut() {
    popover.close(true)
    onLogOut()
  }

  function deleteAccount() {
    popover.close(true)
    onDeleteAccount()
  }

  const ring = cn(
    'ring-1 transition-shadow',
    open ? 'ring-2 ring-accent-line' : 'ring-divider',
  )

  return (
    <div ref={popover.rootRef} className="relative inline-flex">
      <button
        ref={popover.triggerRef}
        type="button"
        aria-haspopup="menu"
        aria-expanded={open}
        aria-controls={open ? menuId : undefined}
        aria-label={label}
        title={label}
        onClick={popover.toggle}
        onKeyDown={onTriggerKeyDown}
        className={cn(
          'relative inline-flex size-10 shrink-0 items-center justify-center rounded-full transition-opacity hover:opacity-85',
          focusRing,
        )}
      >
        {imageUrl ? (
          <img
            src={imageUrl}
            alt=""
            className={cn('size-9 rounded-full object-cover', ring)}
          />
        ) : (
          <span
            className={cn(
              'flex size-9 items-center justify-center rounded-full bg-selected-strong font-display text-sm font-semibold text-ink',
              ring,
            )}
          >
            {initials ?? <Music2 aria-hidden className="size-4 text-accent-fg" />}
          </span>
        )}
      </button>

      {open ? (
        <div
          ref={popover.panelRef}
          id={menuId}
          role="menu"
          tabIndex={-1}
          aria-label={t('nav.account')}
          data-popover-panel
          data-placement={popover.placement}
          style={popover.panelStyle}
          onKeyDown={popover.onPanelKeyDown}
          className={cn(
            popoverSurfaceClass,
            'w-80 max-w-[calc(100vw-1.5rem)] rounded-card py-2',
          )}
        >
          {displayName ? (
            <div className="space-y-1 px-4 pb-3 pt-1">
              <p className="truncate text-control font-semibold text-ink">
                {displayName}
              </p>
              <p className="flex items-center gap-2.5 text-caption text-ink-secondary">
                <SpotifyIcon />
                {t('account.connectedWithSpotify')}
              </p>
            </div>
          ) : null}

          {showPreferences ? (
            <div
              role="group"
              aria-labelledby={preferencesId}
              className="border-t border-divider pt-1"
            >
              <div className="space-y-0.5 px-4 pb-1 pt-2">
                <p id={preferencesId} className="type-caption font-semibold text-ink">
                  {t('preferences.title')}
                </p>
                <p className="text-pretty text-caption text-ink-secondary">
                  {t('preferences.subtitle')}
                </p>
              </div>
              <button
                type="button"
                role="menuitemcheckbox"
                aria-checked={persistToLibrary}
                tabIndex={-1}
                data-popover-item
                onClick={togglePersistToLibrary}
                className={cn(menuItemClass, 'items-start justify-between py-2.5')}
              >
                <span className="min-w-0 space-y-0.5">
                  <span className="block text-ink">{t('preferences.persistToLibrary')}</span>
                  <span className="block text-caption text-ink-secondary">
                    {t('preferences.persistToLibraryHint')}
                  </span>
                </span>
                <SwitchIndicator checked={persistToLibrary} className="mt-0.5" />
              </button>
            </div>
          ) : null}

          <div className="mt-1 border-t border-divider pt-1">
            <button
              type="button"
              role="menuitem"
              tabIndex={-1}
              data-popover-item
              onClick={logOut}
              className={cn(menuItemClass, 'text-ink')}
            >
              <LogOut aria-hidden className="size-4.5 shrink-0 text-ink-secondary" />
              {t('nav.logOut')}
            </button>
          </div>

          <div className="mt-2 border-t border-divider pt-1">
            <button
              type="button"
              role="menuitem"
              tabIndex={-1}
              data-popover-item
              onClick={deleteAccount}
              className={cn(menuItemClass, 'items-start text-danger')}
            >
              <Trash2 aria-hidden className="mt-0.5 size-4.5 shrink-0" />
              {t('nav.deleteAccount')}
            </button>
          </div>
        </div>
      ) : null}
    </div>
  )
}
