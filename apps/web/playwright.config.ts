import { defineConfig, devices } from '@playwright/test'
import { isolatedConfig } from './e2e/isolation/config'

const isolated = isolatedConfig()

export default defineConfig({
  ...isolated,
  testDir: './e2e',
  fullyParallel: true,
  forbidOnly: !!process.env.CI,
  retries: 0,
  reporter: [['html', { open: 'never' }]],
  use: {
    ...isolated.use,
    trace: 'retain-on-failure',
    screenshot: 'only-on-failure',
    video: 'off',
  },
  projects: [{ name: 'chromium', use: { ...devices['Desktop Chrome'] } }],
})
