import { defineConfig, devices } from '@playwright/test'
import { isolatedConfig } from './e2e/isolation/config'

const isolated = isolatedConfig()

export default defineConfig({
  ...isolated,
  testDir: './e2e',
  testMatch: '**/*.visual.ts',
  outputDir: './test-results/ai-visual-review',
  fullyParallel: true,
  forbidOnly: !!process.env.CI,
  retries: 0,
  reporter: 'list',
  use: {
    ...isolated.use,
    locale: 'en-US',
    trace: 'off',
    video: 'off',
  },
  projects: [
    { name: 'desktop', use: { ...devices['Desktop Chrome'], viewport: { width: 1280, height: 900 } } },
    { name: 'mobile', use: { ...devices['Pixel 7'] } },
  ],
})
