import { render, screen } from '@testing-library/react'
import { RecipeSummary } from './recipe-summary'

describe('RecipeSummary', () => {
  it('renders each recipe entry as a term and its description', () => {
    render(
      <RecipeSummary
        items={[
          { label: 'Seeds', value: '3 artists' },
          { label: 'Songs', value: '36' },
        ]}
      />,
    )

    const terms = screen.getAllByRole('term')
    const definitions = screen.getAllByRole('definition')
    expect(terms.map((term) => term.textContent)).toEqual(['Seeds', 'Songs'])
    expect(definitions.map((definition) => definition.textContent)).toEqual(['3 artists', '36'])
  })
})
