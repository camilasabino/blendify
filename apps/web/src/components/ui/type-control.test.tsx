import { render, screen } from '@testing-library/react'
import { MemoryRouter } from 'react-router-dom'
import { AccountMenu } from '@/components/layout/account-menu'
import { LanguageSwitcher } from '@/components/layout/language-switcher'
import { useLocaleStore } from '@/i18n/use-locale'
import userEvent from '@testing-library/user-event'

describe('type-control role', () => {
  beforeEach(() => {
    useLocaleStore.getState().setLocale('en')
    localStorage.clear()
  })

  it('keeps language options on semantic text colors, not the control border color class', async () => {
    const user = userEvent.setup()
    render(
      <MemoryRouter>
        <LanguageSwitcher />
      </MemoryRouter>,
    )

    await user.click(
      screen.getByRole('button', { name: /Language: EN \(English\)/ }),
    )
    const selected = screen.getByRole('menuitemradio', { name: 'English' })
    const spanish = screen.getByRole('menuitemradio', { name: 'Español' })

    expect(selected.className.split(/\s+/)).toEqual(
      expect.arrayContaining(['type-control', 'text-accent-fg']),
    )
    expect(selected.className.split(/\s+/)).not.toContain('text-control')
    expect(spanish.className.split(/\s+/)).toEqual(
      expect.arrayContaining(['type-control', 'text-ink']),
    )
  })

  it('keeps account preference copy on ink roles instead of text-control color', async () => {
    const user = userEvent.setup()
    render(
      <MemoryRouter>
        <AccountMenu
          displayName="Camila"
          imageUrl={null}
          onLogOut={vi.fn()}
          onDeleteAccount={vi.fn()}
        />
      </MemoryRouter>,
    )

    await user.click(
      screen.getByRole('button', { name: 'Account menu: Camila' }),
    )
    const preference = screen.getByRole('menuitemcheckbox', {
      name: /Save to Library/,
    })
    expect(preference.className.split(/\s+/)).toContain('type-control')
    expect(preference.className.split(/\s+/)).not.toContain('text-control')
    expect(preference.querySelector('.text-ink')?.textContent).toMatch(
      /Save to Library/,
    )
    expect(
      preference.querySelector('.text-ink-secondary')?.textContent,
    ).toMatch(/Keeps the recipe/)
  })
})
