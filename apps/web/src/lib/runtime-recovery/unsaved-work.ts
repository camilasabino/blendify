const sources = new Set<symbol>()

export function registerUnsavedWork(): () => void {
  const source = Symbol('unsaved-work')
  sources.add(source)
  return () => {
    sources.delete(source)
  }
}

export function hasUnsavedWork(): boolean {
  return sources.size > 0
}
