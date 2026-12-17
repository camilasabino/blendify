import { act, render, screen } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { createMemoryRouter, RouterProvider } from 'react-router-dom'
import { RootErrorBoundary } from '@/components/recovery/root-error-boundary'
import { RouterErrorFallback } from '@/components/recovery/route-recovery'
import { RuntimeErrorBoundary } from '@/components/recovery/runtime-error-boundary'
import { useLocaleStore } from '@/i18n/use-locale'
import { reloadPage } from '@/lib/runtime-recovery/reload-page'

vi.mock('@/lib/runtime-recovery/reload-page', () => ({ reloadPage: vi.fn() }))

function Broken(): never {
  throw new Error('Cannot read properties of undefined (reading "internalSecret")')
}

beforeEach(() => {
  vi.spyOn(console, 'error').mockImplementation(() => {})
  useLocaleStore.getState().setLocale('en')
})

afterEach(() => {
  vi.restoreAllMocks()
  vi.mocked(reloadPage).mockClear()
})

describe('RootErrorBoundary', () => {
  it('catches a failure outside the router and reloads on request', async () => {
    const user = userEvent.setup()
    render(
      <RootErrorBoundary>
        <Broken />
      </RootErrorBoundary>,
    )

    expect(
      screen.getByRole('heading', { name: 'We couldn’t show this page' }),
    ).toHaveFocus()
    expect(
      screen.getByText('Something went wrong and the page stopped. Reload to continue.'),
    ).toBeVisible()
    expect(screen.getByRole('link', { name: 'Back to Create' })).toHaveAttribute(
      'href',
      '/create',
    )
    expect(document.body.textContent).not.toMatch(/internalSecret|Unexpected Application/)

    await user.click(screen.getByRole('button', { name: 'Reload page' }))
    expect(reloadPage).toHaveBeenCalledTimes(1)
  })

  it('renders its copy in the visitor’s language', () => {
    useLocaleStore.getState().setLocale('pt')
    render(
      <RootErrorBoundary>
        <Broken />
      </RootErrorBoundary>,
    )

    expect(
      screen.getByRole('heading', { name: 'Não conseguimos mostrar esta página' }),
    ).toBeVisible()
    expect(screen.getByRole('button', { name: 'Recarregar página' })).toBeVisible()
  })

  it('renders healthy children untouched', () => {
    render(
      <RootErrorBoundary>
        <p>All good</p>
      </RootErrorBoundary>,
    )

    expect(screen.getByText('All good')).toBeVisible()
  })
})

describe('RouterErrorFallback', () => {
  it('replaces the React Router default error screen', () => {
    const router = createMemoryRouter(
      [{ path: '*', element: <Broken />, ErrorBoundary: RouterErrorFallback }],
      { initialEntries: ['/library'] },
    )
    render(<RouterProvider router={router} />)

    expect(
      screen.getByRole('heading', { name: 'We couldn’t show this page' }),
    ).toBeVisible()
    expect(screen.getByRole('button', { name: 'Reload page' })).toBeVisible()
    expect(screen.getByRole('link', { name: 'Back to Create' })).toBeVisible()
    expect(document.body.textContent).not.toMatch(
      /Unexpected Application Error|Hey developer|internalSecret/,
    )
  })

  it('does not offer Back to Create when the user is already on Create', () => {
    const router = createMemoryRouter(
      [{ path: '*', element: <Broken />, ErrorBoundary: RouterErrorFallback }],
      { initialEntries: ['/create'] },
    )
    render(<RouterProvider router={router} />)

    expect(screen.queryByRole('link', { name: 'Back to Create' })).toBeNull()
  })
})

describe('RuntimeErrorBoundary', () => {
  it('shows the fallback, counts repeated failures and recovers when its keys change', () => {
    let explode = true
    function Flaky() {
      if (explode) {
        throw new Error('boom')
      }
      return <p>Recovered</p>
    }
    const fallback = vi.fn(({ failures, reset }: { failures: number; reset: () => void }) => (
      <button type="button" onClick={reset}>
        failed {failures}
      </button>
    ))
    const { rerender } = render(
      <RuntimeErrorBoundary resetKeys={['/a']} fallback={fallback}>
        <Flaky />
      </RuntimeErrorBoundary>,
    )

    expect(screen.getByRole('button', { name: 'failed 1' })).toBeVisible()

    act(() => screen.getByRole('button', { name: 'failed 1' }).click())
    expect(screen.getByRole('button', { name: 'failed 2' })).toBeVisible()

    explode = false
    rerender(
      <RuntimeErrorBoundary resetKeys={['/b']} fallback={fallback}>
        <Flaky />
      </RuntimeErrorBoundary>,
    )
    expect(screen.getByText('Recovered')).toBeVisible()
  })

  it('stays failed while its keys stay the same', () => {
    const { rerender } = render(
      <RuntimeErrorBoundary resetKeys={['/a']} fallback={() => <p>fallback</p>}>
        <Broken />
      </RuntimeErrorBoundary>,
    )

    rerender(
      <RuntimeErrorBoundary resetKeys={['/a']} fallback={() => <p>fallback</p>}>
        <Broken />
      </RuntimeErrorBoundary>,
    )

    expect(screen.getByText('fallback')).toBeVisible()
  })
})
