import { render, screen } from '@testing-library/react'
import { useLocaleStore } from '@/i18n/use-locale'
import { ExplicitBadge, TrackTitle } from './explicit-badge'

describe('ExplicitBadge', () => {
  afterEach(() => useLocaleStore.getState().setLocale('en'))

  it('marks explicit content with an accessible label and tooltip', () => {
    render(<ExplicitBadge explicit />)

    const badge = screen.getByRole('img', { name: 'Explicit content' })
    expect(badge).toHaveAttribute('title', 'Explicit content')
    expect(badge).toHaveTextContent('E')
  })

  it.each([
    ['es', 'Contenido explícito'],
    ['pt', 'Conteúdo explícito'],
  ] as const)('localizes the label in %s', (locale, label) => {
    useLocaleStore.getState().setLocale(locale)
    render(<ExplicitBadge explicit />)

    expect(screen.getByRole('img', { name: label })).toHaveAttribute('title', label)
  })

  it.each([false, undefined])(
    'shows no badge when the classification is %s',
    (explicit) => {
      const { container } = render(<ExplicitBadge explicit={explicit} />)

      expect(container).toBeEmptyDOMElement()
    },
  )
})

describe('TrackTitle', () => {
  it('keeps the full title reachable when truncated and puts the badge next to it', () => {
    render(<TrackTitle name="A very long provider title" explicit />)

    const title = screen.getByText('A very long provider title')
    expect(title).toHaveAttribute('title', 'A very long provider title')
    expect(title).toHaveClass('truncate')
    expect(title.nextElementSibling).toBe(
      screen.getByRole('img', { name: 'Explicit content' }),
    )
  })

  it('renders the unmodified provider title without a badge when not explicit', () => {
    render(<TrackTitle name="Mercy (Live at Abbey Road)" explicit={false} />)

    expect(screen.getByText('Mercy (Live at Abbey Road)')).toBeVisible()
    expect(screen.queryByRole('img')).toBeNull()
  })
})
