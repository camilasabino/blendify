import path from 'node:path'
import { loadEnv } from 'vite'
import { configDefaults, defineConfig } from 'vitest/config'
import react from '@vitejs/plugin-react'
import tailwindcss from '@tailwindcss/vite'
import { assertProductionApiUrl } from './config/api-url.ts'
import { routeDocumentsPlugin } from './config/route-documents.ts'
import * as appRoutes from './src/lib/app-routes.ts'
import { INDEXABLE_PATHS, publicPage } from './src/lib/site-metadata.ts'

const routeDocuments = {
  publicPages: INDEXABLE_PATHS.map((pathname) => ({
    path: pathname,
    ...publicPage(pathname, 'en')!,
  })),
  privatePaths: Object.values(appRoutes),
}

export default defineConfig(({ command, mode }) => {
  if (command === 'build' && mode === 'production') {
    assertProductionApiUrl(loadEnv(mode, __dirname, 'VITE_').VITE_API_URL)
  }

  const isVitest = Boolean(process.env.VITEST)

  return {
    envDir: isVitest
      ? path.resolve(__dirname, 'src/test/empty-env')
      : __dirname,
    plugins: [react(), tailwindcss(), routeDocumentsPlugin(routeDocuments)],
    build: {
      assetsInlineLimit: (filePath: string) =>
        filePath.includes('/assets/spotify/') ? false : undefined,
    },
    resolve: {
      alias: {
        '@': path.resolve(__dirname, './src'),
        '@melofuse/contracts': path.resolve(
          __dirname,
          '../../packages/contracts/src/index.ts',
        ),
      },
    },
    test: {
      environment: 'jsdom',
      globals: true,
      // Date fixtures sit at 12:00Z; zones at UTC+12 or later render the next calendar day.
      env: { TZ: 'UTC' },
      setupFiles: ['./src/test/setup.ts'],
      // Playwright owns browser specs. Vitest owns the QA redaction unit file.
      include: [...configDefaults.include, 'e2e/fixtures/**/*.unit.ts'],
      exclude: [...configDefaults.exclude, 'e2e/**/*.spec.ts', 'e2e/**/*.visual.ts'],
      coverage: {
        provider: 'v8',
        reporter: ['text', 'text-summary', 'lcov', 'json-summary'],
        reportsDirectory: './coverage',
        include: ['src/**/*.{ts,tsx}', 'config/**/*.ts'],
        exclude: [
          'src/**/*.{test,spec}.{ts,tsx}',
          'src/test/**',
          'src/**/*.d.ts',
          'config/**/*.test.ts',
          'e2e/**',
        ],
      },
    },
  }
})
