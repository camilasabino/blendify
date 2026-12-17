import { ApiError } from '@/lib/api-error'
import { isModuleLoadError, ModuleLoadError } from './module-load-error'

describe('isModuleLoadError', () => {
  it.each([
    ['Chromium', 'Failed to fetch dynamically imported module: https://melofuse.app/assets/library-page-Ab12.js'],
    ['Firefox', 'error loading dynamically imported module: https://melofuse.app/assets/library-page-Ab12.js'],
    ['Safari', 'Importing a module script failed.'],
    ['module MIME mismatch', 'Failed to load module script: Expected a JavaScript module script'],
    ['Vite preload helper', 'Unable to preload CSS for /assets/library-page-Ab12.css'],
  ])('recognizes the %s message', (_browser, message) => {
    expect(isModuleLoadError(new TypeError(message))).toBe(true)
  })

  it('recognizes a ChunkLoadError by name', () => {
    const error = new Error('Loading chunk 7 failed.')
    error.name = 'ChunkLoadError'

    expect(isModuleLoadError(error)).toBe(true)
  })

  it('recognizes its own wrapper', () => {
    expect(isModuleLoadError(new ModuleLoadError({ cause: null }))).toBe(true)
  })

  it.each([
    new TypeError("Cannot read properties of undefined (reading 'map')"),
    new TypeError('Failed to fetch'),
    new ApiError('Request failed (503)', 503),
    'Failed to fetch dynamically imported module',
    null,
  ])('leaves %s alone', (error) => {
    expect(isModuleLoadError(error)).toBe(false)
  })
})
