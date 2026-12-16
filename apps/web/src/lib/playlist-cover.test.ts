import { melofuseIsotypeCuts } from '@/components/brand/melofuse-isotype'
import { renderPlaylistCoverBase64 } from './playlist-cover'

type Paints = {
  colors: string[]
  texts: Array<{ text: string; x: number }>
  paths: string[]
}

class RecordingPath2D {
  readonly d: string

  constructor(d: string) {
    this.d = d
  }
}

function fakeContext(calls: string[], paints?: Paints) {
  const gradient = { addColorStop: () => undefined }
  return new Proxy(
    {},
    {
      get(_target, property) {
        if (property === 'measureText') {
          return () => ({ width: 10 })
        }
        if (
          property === 'createLinearGradient' ||
          property === 'createRadialGradient'
        ) {
          return () => gradient
        }
        if (property === 'fill') {
          return (path?: RecordingPath2D) => {
            calls.push('fill')
            if (path) {
              paints?.paths.push(path.d)
            }
          }
        }
        if (property === 'fillText') {
          return (text: string, x: number) => {
            calls.push('fillText')
            paints?.texts.push({ text, x })
          }
        }
        return () => {
          calls.push(String(property))
        }
      },
      set(_target, property, value) {
        if (
          paints &&
          (property === 'fillStyle' || property === 'strokeStyle') &&
          typeof value === 'string'
        ) {
          paints.colors.push(value)
        }
        return true
      },
    },
  ) as unknown as CanvasRenderingContext2D
}

describe('renderPlaylistCoverBase64', () => {
  beforeEach(() => vi.stubGlobal('Path2D', RecordingPath2D))
  afterEach(() => {
    vi.restoreAllMocks()
    vi.unstubAllGlobals()
  })

  it('draws a Melofuse-owned cover without loading or drawing any image', async () => {
    const calls: string[] = []
    const canvas = document.createElement('canvas')
    vi.spyOn(canvas, 'getContext').mockReturnValue(
      fakeContext(calls) as unknown as ReturnType<typeof canvas.getContext>,
    )
    vi.spyOn(canvas, 'toDataURL').mockReturnValue(
      'data:image/jpeg;base64,AAAA',
    )
    const createElement = document.createElement.bind(document)
    vi.spyOn(document, 'createElement').mockImplementation(
      (tag: string, options?: ElementCreationOptions) =>
        tag === 'canvas' ? canvas : createElement(tag, options),
    )
    const imageConstructor = vi.fn()
    vi.stubGlobal('Image', imageConstructor)

    const cover = await renderPlaylistCoverBase64({
      title: 'Melofuse · Discover · Sade',
      kind: 'discover',
    })

    expect(cover).toBe('AAAA')
    expect(calls.length).toBeGreaterThan(0)
    expect(calls).not.toContain('drawImage')
    expect(imageConstructor).not.toHaveBeenCalled()
    vi.unstubAllGlobals()
  })

  it('accepts no Spotify image input', () => {
    type Input = Parameters<typeof renderPlaylistCoverBase64>[0]
    const keys: Array<keyof Input> = ['title', 'kind']
    expect(keys).toEqual(['title', 'kind'])
    // @ts-expect-error Spotify artwork must not be passed to the cover renderer.
    const invalid: Input = { title: 'Mix', imageUrls: ['https://i.scdn.co/image/a'] }
    expect(invalid.title).toBe('Mix')
  })

  it('keeps the Melofuse mark clear of the top-left corner and avoids green palettes', async () => {
    const paints: Paints = { colors: [], texts: [], paths: [] }
    const canvas = document.createElement('canvas')
    vi.spyOn(canvas, 'getContext').mockReturnValue(
      fakeContext([], paints) as unknown as ReturnType<typeof canvas.getContext>,
    )
    vi.spyOn(canvas, 'toDataURL').mockReturnValue('data:image/jpeg;base64,AAAA')
    const createElement = document.createElement.bind(document)
    vi.spyOn(document, 'createElement').mockImplementation(
      (tag: string, options?: ElementCreationOptions) =>
        tag === 'canvas' ? canvas : createElement(tag, options),
    )

    for (const kind of ['mix', 'discover'] as const) {
      for (let seed = 0; seed < 40; seed += 1) {
        await renderPlaylistCoverBase64({ title: `Seed ${seed}`, kind })
      }
    }

    const mark = paints.texts.find((entry) => entry.text === 'Melofuse')
    expect(mark).toBeDefined()
    expect(mark!.x).toBeGreaterThan(320)
    expect(paints.paths.length).toBeGreaterThan(0)
    expect(new Set(paints.paths)).toEqual(new Set([melofuseIsotypeCuts.small.path]))
    expect(paints.texts.some((entry) => entry.text === 'MELOFUSE')).toBe(false)
    const greenish = paints.colors.filter((color) => {
      const match = /^#([0-9a-f]{2})([0-9a-f]{2})([0-9a-f]{2})/i.exec(color)
      if (!match) {
        return false
      }
      const [r, g, b] = [match[1], match[2], match[3]].map((hex) =>
        Number.parseInt(hex, 16),
      )
      return g > r + 20 && g > b + 20
    })
    expect(greenish).toEqual([])
  })
})
