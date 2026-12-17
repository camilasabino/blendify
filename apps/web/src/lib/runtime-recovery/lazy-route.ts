import { lazy, type ComponentType } from 'react'
import { isModuleLoadError, ModuleLoadError } from './module-load-error'
import { registerRouteLoader } from './route-preflight'

export function lazyRoute(
  load: () => Promise<{ default: ComponentType }>,
) {
  registerRouteLoader(load)
  return lazy(async () => {
    try {
      return await load()
    } catch (error) {
      if (!isModuleLoadError(error)) {
        throw error
      }
      throw new ModuleLoadError({ cause: error })
    }
  })
}
