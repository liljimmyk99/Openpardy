import { defineConfig } from '@playwright/test'

// Runs against the built app in out/ (`pnpm test:e2e` builds first).
export default defineConfig({
  testDir: 'tests/e2e',
  timeout: 60_000,
  retries: process.env['CI'] === undefined ? 0 : 1,
  workers: 1,
  reporter: [['list'], ['html', { open: 'never' }]],
  use: {
    trace: 'retain-on-failure',
    screenshot: 'only-on-failure',
  },
})
