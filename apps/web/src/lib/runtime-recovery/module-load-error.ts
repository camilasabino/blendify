const MODULE_LOAD_FAILURE_MESSAGES = [
  /failed to fetch dynamically imported module/i,
  /error loading dynamically imported module/i,
  /importing a module script failed/i,
  /failed to load module script/i,
  /unable to preload css/i,
]

export class ModuleLoadError extends Error {
  constructor(options: { cause: unknown }) {
    super('A page module could not be loaded', options)
    this.name = 'ModuleLoadError'
  }
}

export function isModuleLoadError(error: unknown): boolean {
  if (error instanceof ModuleLoadError) {
    return true
  }
  if (!(error instanceof Error)) {
    return false
  }
  return (
    error.name === 'ChunkLoadError' ||
    MODULE_LOAD_FAILURE_MESSAGES.some((pattern) => pattern.test(error.message))
  )
}
