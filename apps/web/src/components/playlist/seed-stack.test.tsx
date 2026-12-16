import { fireEvent, render, screen } from '@testing-library/react'
import { SeedStack } from './seed-stack'

const seeds = ['Aurora Vale', 'Low Tide', 'Marlo', 'Night Signal', 'Paper Moons', 'Quiet Harbor'].map(
  (name, index) => ({ id: `seed-${index}`, name }),
)

describe('SeedStack', () => {
  it('exposes the stack as one labelled image', () => {
    render(<SeedStack seeds={seeds} label="Seeds: Aurora Vale, Low Tide and 4 more" />)

    expect(screen.getByRole('img', { name: 'Seeds: Aurora Vale, Low Tide and 4 more' })).toBeInTheDocument()
  })

  it('shows up to the maximum and summarizes the rest', () => {
    render(<SeedStack seeds={seeds} label="Seeds" max={4} />)
    const stack = screen.getByRole('img', { name: 'Seeds' })

    expect(stack.children).toHaveLength(5)
    expect(stack).toHaveTextContent('+2')
  })

  it('omits the overflow disc when every seed fits', () => {
    render(<SeedStack seeds={seeds.slice(0, 2)} label="Seeds" />)

    expect(screen.getByRole('img', { name: 'Seeds' }).children).toHaveLength(2)
  })

  it('renders a provided icon instead of an initial', () => {
    render(
      <SeedStack
        seeds={[{ id: 'g', name: 'Jazz', icon: <svg data-testid="genre-icon" /> }]}
        label="Genres"
      />,
    )

    expect(screen.getByTestId('genre-icon')).toBeInTheDocument()
    expect(screen.getByRole('img', { name: 'Genres' })).not.toHaveTextContent('J')
  })

  it('falls back to the initial when artwork fails to load', () => {
    const { container } = render(
      <SeedStack
        seeds={[{ id: 'sade', name: 'Sade', imageUrl: 'https://i.scdn.co/image/sade' }]}
        label="Artists"
      />,
    )

    fireEvent.error(container.querySelector('img')!)

    expect(screen.getByRole('img', { name: 'Artists' })).toHaveTextContent('S')
    expect(container.querySelector('img')).toBeNull()
  })

  it('shows album artwork whole, square and without ring or overlap', () => {
    const { container } = render(
      <SeedStack
        seeds={[
          { id: 'a', name: 'First song', imageUrl: 'https://i.scdn.co/image/a', artwork: 'album' },
          { id: 'b', name: 'Second song', imageUrl: 'https://i.scdn.co/image/b', artwork: 'album' },
        ]}
        label="Tracks"
      />,
    )

    const images = container.querySelectorAll('img')
    expect(images).toHaveLength(2)
    for (const image of images) {
      expect(image).toHaveClass('aspect-square', 'object-contain', 'rounded-[4px]')
      expect(image).not.toHaveClass('object-cover')
      expect(image.parentElement).not.toHaveClass('rounded-full', 'ring-3')
      expect(image.parentElement).toHaveStyle({ marginLeft: '0px' })
    }
  })

  it('keeps artist photos as overlapping circles', () => {
    const { container } = render(
      <SeedStack
        seeds={[
          { id: 'a', name: 'Sade', imageUrl: 'https://i.scdn.co/image/a' },
          { id: 'b', name: 'Prince', imageUrl: 'https://i.scdn.co/image/b' },
        ]}
        label="Artists"
      />,
    )

    const images = container.querySelectorAll('img')
    expect(images[1]).toHaveClass('object-cover')
    expect(images[1].parentElement).toHaveClass('rounded-full', 'ring-3')
    expect(images[1].parentElement).toHaveStyle({ marginLeft: '-12px' })
  })
})
