import { render, screen } from '@testing-library/react'
import { PreviewStage } from '@/components/playlist/preview-stage'

describe('PreviewStage', () => {
  it('keeps identity, actions, and music in document order for keyboard readers', () => {
    render(
      <PreviewStage
        identity={<h2>Identity</h2>}
        actions={<button type="button">Save</button>}
        music={<ol aria-label='Songs in this Fuselist'><li>Track</li></ol>}
      />,
    )

    const stage = screen.getByRole('heading', { name: 'Identity' }).closest('div')
      ?.parentElement
    expect(stage?.textContent).toMatch(/Identity[\s\S]*Save[\s\S]*Track/)
    expect(screen.getByRole('list', { name: 'Songs in this Fuselist' })).toBeVisible()
  })

  it('exposes the wide two-column container query for full-width results', () => {
    const { container } = render(
      <PreviewStage identity={<p>Ready</p>} actions={<p>Next</p>} music={<p>Songs</p>} />,
    )

    expect(container.firstElementChild?.className).toContain('@container')
    expect(container.querySelector('.grid')?.className).toContain(
      '@min-[52rem]:grid-cols-[minmax(0,1fr)_21.5rem]',
    )
  })
})
