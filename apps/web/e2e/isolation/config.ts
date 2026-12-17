import path from 'node:path'
import type { PlaywrightTestConfig } from '@playwright/test'
import { APP_ORIGIN_ENV } from './origins'

export function isolatedConfig() {
  if (process.env.PLAYWRIGHT_BASE_URL) {
    throw new Error(
      'PLAYWRIGHT_BASE_URL is not supported: this suite always starts its own web server ' +
        'from the current checkout. Unset it and run again.',
    )
  }

  return {
    globalSetup: path.join(import.meta.dirname, 'app-server.ts'),
    use: {
      baseURL: process.env[APP_ORIGIN_ENV],
      serviceWorkers: 'block',
      launchOptions: {
        // Second layer under the request guard: nothing but loopback resolves.
        args: ['--host-resolver-rules=MAP * ~NOTFOUND , EXCLUDE 127.0.0.1'],
      },
    },
  } satisfies PlaywrightTestConfig
}
