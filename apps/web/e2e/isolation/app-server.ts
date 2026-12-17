import path from 'node:path'
import { createServer } from 'vite'
import { API_ORIGIN, APP_ORIGIN_ENV } from './origins'

const WEB_ROOT = path.resolve(import.meta.dirname, '../..')

export default async function startAppServer(): Promise<() => Promise<void>> {
  for (const name of Object.keys(process.env)) {
    if (name.startsWith('VITE_')) {
      delete process.env[name]
    }
  }
  process.env.VITE_API_URL = API_ORIGIN

  const server = await createServer({
    root: WEB_ROOT,
    configFile: path.join(WEB_ROOT, 'vite.config.ts'),
    mode: 'development',
    envDir: false,
    // A dev server from this same checkout owns the default cache directory.
    cacheDir: path.join(WEB_ROOT, 'node_modules/.vite-e2e'),
    server: { host: '127.0.0.1', port: 0, strictPort: true },
  })
  await server.listen()

  const address = server.httpServer?.address()
  if (!address || typeof address === 'string') {
    await server.close()
    throw new Error('The E2E app server did not report the port it bound.')
  }

  process.env[APP_ORIGIN_ENV] = `http://127.0.0.1:${address.port}`

  return () => server.close()
}
