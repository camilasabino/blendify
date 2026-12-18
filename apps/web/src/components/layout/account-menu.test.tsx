import { render, screen, within } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { MemoryRouter } from 'react-router-dom'
import { useLocaleStore } from '@/i18n/use-locale'
import { readPersistToLibraryPreference } from '@/lib/persist-to-library-preference'
import { AccountMenu } from './account-menu'

function renderMenu(
  onLogOut = vi.fn(),
  onDeleteAccount = vi.fn(),
  showPreferences = true,
) {
  render(
    <MemoryRouter>
      <AccountMenu
        displayName="camila"
        imageUrl="https://example.com/avatar.jpg"
        showPreferences={showPreferences}
        onLogOut={onLogOut}
        onDeleteAccount={onDeleteAccount}
      />
      <button type="button">Outside</button>
    </MemoryRouter>,
  )
  return {
    trigger: screen.getByRole('button', { name: 'Account menu: camila' }),
    onLogOut,
    onDeleteAccount,
  }
}

describe('AccountMenu', () => {
  beforeEach(() => {
    useLocaleStore.getState().setLocale('en')
    localStorage.clear()
  })

  it('opens a menu anchored to the avatar with the first item focused', async () => {
    const user = userEvent.setup()
    const { trigger } = renderMenu()

    await user.click(trigger)

    expect(trigger).toHaveAttribute('aria-expanded', 'true')
    expect(screen.getByRole('menu', { name: 'Account menu' })).toHaveTextContent(
      'camila',
    )
    expect(screen.getByRole('menu')).toHaveTextContent('Connected with Spotify')
    expect(
      screen.getByRole('menuitemcheckbox', { name: /Save to Library/ }),
    ).toHaveFocus()
    expect(
      screen.getAllByRole('menuitem').map((item) => item.textContent),
    ).toEqual(['Log out', 'Disconnect Spotify and delete account…'])
  })

  it('keeps Preferences inside the menu and persists the Library choice', async () => {
    const user = userEvent.setup()
    const { trigger } = renderMenu()

    await user.click(trigger)
    const group = screen.getByRole('group', { name: 'Preferences' })
    const saveToLibrary = within(group).getByRole('menuitemcheckbox', {
      name: /Save to Library/,
    })
    expect(saveToLibrary).toHaveAttribute('aria-checked', 'true')

    await user.click(saveToLibrary)

    expect(saveToLibrary).toHaveAttribute('aria-checked', 'false')
    expect(readPersistToLibraryPreference()).toBe(false)
    expect(screen.getByRole('menu')).toBeInTheDocument()

    await user.keyboard('{Escape}')
    await user.click(trigger)
    expect(
      screen.getByRole('menuitemcheckbox', { name: /Save to Library/ }),
    ).toHaveAttribute('aria-checked', 'false')
  })

  it('leaves out Preferences for accounts that cannot create playlists', async () => {
    const user = userEvent.setup()
    const { trigger } = renderMenu(vi.fn(), vi.fn(), false)

    await user.click(trigger)

    expect(screen.queryByRole('menuitemcheckbox')).toBeNull()
    expect(screen.queryByRole('group', { name: 'Preferences' })).toBeNull()
    expect(screen.getByRole('menuitem', { name: 'Log out' })).toHaveFocus()
  })

  it('shows initials instead of an image when the profile has none', () => {
    render(
      <MemoryRouter>
        <AccountMenu
          displayName="Demo Listener"
          imageUrl={null}
          onLogOut={vi.fn()}
          onDeleteAccount={vi.fn()}
        />
      </MemoryRouter>,
    )

    expect(
      screen.getByRole('button', { name: 'Account menu: Demo Listener' }),
    ).toHaveTextContent('DL')
  })

  it.each([
    ['en', 'Account menu', 'Connected with Spotify'],
    ['es', 'Menú de cuenta', 'Conectado con Spotify'],
    ['pt', 'Menu da conta', 'Conectado ao Spotify'],
  ] as const)(
    'falls back to the generic state when the profile has no name (%s)',
    async (locale, label, identityCaption) => {
      useLocaleStore.getState().setLocale(locale)
      const user = userEvent.setup()
      render(
        <MemoryRouter>
          <AccountMenu
            displayName=""
            imageUrl={null}
            onLogOut={vi.fn()}
            onDeleteAccount={vi.fn()}
          />
        </MemoryRouter>,
      )

      const trigger = screen.getByRole('button', { name: label })
      expect(trigger).toHaveTextContent('')
      expect(trigger.querySelector('svg')).not.toBeNull()

      await user.click(trigger)

      expect(screen.getByRole('menu', { name: label })).not.toHaveTextContent(identityCaption)
    },
  )

  it('logs out through the provided handler', async () => {
    const user = userEvent.setup()
    const { trigger, onLogOut } = renderMenu()

    await user.click(trigger)
    await user.click(screen.getByRole('menuitem', { name: 'Log out' }))

    expect(onLogOut).toHaveBeenCalledOnce()
    expect(screen.queryByRole('menu')).not.toBeInTheDocument()
  })

  it('asks the shell to start account deletion', async () => {
    const user = userEvent.setup()
    const { trigger, onDeleteAccount } = renderMenu()

    await user.click(trigger)
    await user.click(
      screen.getByRole('menuitem', {
        name: 'Disconnect Spotify and delete account…',
      }),
    )

    expect(onDeleteAccount).toHaveBeenCalledOnce()
    expect(screen.queryByRole('menu')).not.toBeInTheDocument()
  })

  it('opens from the keyboard and returns focus on Escape', async () => {
    const user = userEvent.setup()
    const { trigger } = renderMenu()

    trigger.focus()
    await user.keyboard('{ArrowDown}')
    expect(
      screen.getByRole('menuitemcheckbox', { name: /Save to Library/ }),
    ).toHaveFocus()
    await user.keyboard('{ArrowDown}')
    expect(screen.getByRole('menuitem', { name: 'Log out' })).toHaveFocus()

    await user.keyboard('{Escape}')
    expect(screen.queryByRole('menu')).not.toBeInTheDocument()
    expect(trigger).toHaveFocus()
  })

  it('closes on outside click', async () => {
    const user = userEvent.setup()
    const { trigger } = renderMenu()

    await user.click(trigger)
    await user.click(screen.getByRole('button', { name: 'Outside' }))

    expect(screen.queryByRole('menu')).not.toBeInTheDocument()
  })
})
