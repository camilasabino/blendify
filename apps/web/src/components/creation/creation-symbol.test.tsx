import { render } from '@testing-library/react'
import { melofuseIsotypeCuts } from '@/components/brand/melofuse-isotype'
import { CreationSymbol } from '@/components/creation/creation-symbol'
import { CREATION_SYMBOLS } from '@/components/creation/creation-symbol-geometry'
import type { CreationMethodId } from '@/lib/creation-methods'

function layerPaths(container: HTMLElement, layer: string) {
  return [...container.querySelectorAll(`g[data-layer="${layer}"] path`)]
}

describe('CreationSymbol', () => {
  it('builds the M from the master isotype without altering it', () => {
    const paths = CREATION_SYMBOLS.mix.modules.map((module) => module.path)

    expect(paths).toHaveLength(3)
    expect(paths.join(' ')).toBe(melofuseIsotypeCuts.master.path)
    expect(CREATION_SYMBOLS.mix.width).toBe(melofuseIsotypeCuts.master.width)
  })

  it('mirrors the lower module of the C across the horizontal axis', () => {
    const [upper, lower] = CREATION_SYMBOLS.ai.modules.map((module) => module.path)
    const mirrored = upper
      .replace(
        /A(\S+) (\S+) (\S+) (\S+) (\S+) (\S+) (\S+)/g,
        (_, rx, ry, rotation, large, sweep, x, y) =>
          `A${rx} ${ry} ${rotation} ${large} ${1 - Number(sweep)} ${x} @${100 - Number(y)}`,
      )
      .replace(/([ML])(\S+) (\S+)/g, (_, command, x, y) => `${command}${x} ${100 - Number(y)}`)
      .replaceAll('@', '')

    expect(lower).toBe(mirrored)
  })

  it.each<[CreationMethodId, string[]]>([
    ['mix', ['stroke-accent', 'stroke-ink', 'stroke-accent']],
    ['discover', ['stroke-ink', 'stroke-accent']],
    ['ai', ['stroke-accent', 'stroke-ink']],
  ])('outlines the %s modules in their assigned colors', (id, strokes) => {
    const { container } = render(<CreationSymbol id={id} />)
    const front = layerPaths(container, 'front')

    expect(front).toHaveLength(strokes.length)
    front.forEach((path, index) => expect(path).toHaveClass(strokes[index]))
  })

  it.each<CreationMethodId>(['mix', 'discover', 'ai'])(
    'draws an ivory and an amber echo behind the %s symbol with the same geometry',
    (id) => {
      const { container } = render(<CreationSymbol id={id} />)
      const layers = [...container.querySelectorAll('g[data-layer]')].map((g) =>
        g.getAttribute('data-layer'),
      )
      const geometry = (layer: string) =>
        layerPaths(container, layer).map((path) => path.getAttribute('d'))

      expect(layers).toEqual(['echo-far', 'echo-near', 'front'])
      expect(geometry('echo-far')).toEqual(geometry('front'))
      expect(geometry('echo-near')).toEqual(geometry('front'))
      for (const path of layerPaths(container, 'echo-far')) {
        expect(path).toHaveClass('stroke-ink')
      }
      for (const path of layerPaths(container, 'echo-near')) {
        expect(path).toHaveClass('stroke-accent')
      }
    },
  )

  it('shares the line-art stroke on every path and stays decorative', () => {
    const { container } = render(<CreationSymbol id="discover" />)

    for (const path of container.querySelectorAll('path')) {
      expect(path).toHaveClass('line-art')
      expect(path).not.toHaveAttribute('stroke-width')
    }
    expect(container.querySelector('svg')).toHaveAttribute('aria-hidden', 'true')
    expect(container.textContent).toBe('')
  })
})
