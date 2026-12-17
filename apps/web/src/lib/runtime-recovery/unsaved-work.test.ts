import { hasUnsavedWork, registerUnsavedWork } from './unsaved-work'

describe('unsaved work registry', () => {
  it('reports unsaved work until every source is released', () => {
    expect(hasUnsavedWork()).toBe(false)

    const first = registerUnsavedWork()
    const second = registerUnsavedWork()
    first()
    expect(hasUnsavedWork()).toBe(true)

    second()
    expect(hasUnsavedWork()).toBe(false)
  })

  it('ignores a source released twice', () => {
    const first = registerUnsavedWork()
    const second = registerUnsavedWork()

    first()
    first()

    expect(hasUnsavedWork()).toBe(true)
    second()
  })
})
