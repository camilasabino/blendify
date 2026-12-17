import { ModuleLoadError } from './module-load-error'
import {
  areRoutesVerified,
  forgetVerifiedRoutes,
  registerRouteLoader,
  verifyRoutesLoadable,
} from './route-preflight'

const stale = () =>
  Promise.reject(new TypeError('Failed to fetch dynamically imported module: /assets/a.js'))

beforeEach(() => forgetVerifiedRoutes())

describe('route preflight', () => {
  it('verifies once every registered route can be loaded', async () => {
    const remove = registerRouteLoader(() => Promise.resolve({ default: () => null }))

    expect(await verifyRoutesLoadable()).toBe(true)
    expect(areRoutesVerified()).toBe(true)
    remove()
  })

  it('reports routes whose module has been removed, without verifying', async () => {
    const remove = registerRouteLoader(stale)

    expect(await verifyRoutesLoadable()).toBe(false)
    expect(areRoutesVerified()).toBe(false)
    remove()
  })

  it('treats a wrapped module load error as a removed route', async () => {
    const remove = registerRouteLoader(() =>
      Promise.reject(new ModuleLoadError({ cause: new Error('x') })),
    )

    expect(await verifyRoutesLoadable()).toBe(false)
    remove()
  })

  it('does not mistake an unrelated failure for a new version', async () => {
    const remove = registerRouteLoader(() => Promise.reject(new Error('boom')))

    expect(await verifyRoutesLoadable()).toBe(true)
    remove()
  })
})
