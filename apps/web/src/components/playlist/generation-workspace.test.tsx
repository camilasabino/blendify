import { render } from '@testing-library/react'
import { GenerationWorkspace } from '@/components/playlist/generation-form-shared'

describe('GenerationWorkspace', () => {
  it('does not reserve the recipe column when the aside is collapsed', () => {
    const { container } = render(
      <GenerationWorkspace aside={null}>
        <div data-testid="result">result</div>
      </GenerationWorkspace>,
    )

    expect(container.firstElementChild?.className).not.toContain(
      'lg:grid-cols-[minmax(0,1fr)_21.5rem]',
    )
  })

  it('uses the recipe column only while the aside is open', () => {
    const { container } = render(
      <GenerationWorkspace aside={<aside>recipe</aside>}>
        <div>form</div>
      </GenerationWorkspace>,
    )

    expect(container.firstElementChild?.className).toContain(
      'lg:grid-cols-[minmax(0,1fr)_21.5rem]',
    )
  })
})
