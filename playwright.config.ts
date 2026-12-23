import { test, expect } from '@playwright/test'
import { defineConfig } from '@playwright/test'

export default defineConfig({
  testDir: './tests/e2e',
  timeout: 30000,
  expect: {
    timeout: 5000
  },
  retries: 0,
  worker: 'isolated',
  // Look for test files in the tests/e2e directory
  fullyParallel: true,
  // Run headless by default
  headless: true,
  // Configure web servers to run tests against
  webServer: {
    command: 'npm run start',
    url: 'http://localhost:3000',
    reuseExistingServer: true,
    // Stop the web server when the test finishes
    // timeout: 120000,
  },
  // Reporter configuration
  reporter: [
    ['list'],
    ['html', { open: 'never' }]
  ],
  // Test timeout settings
  use: {
    browser: 'chromium',
    headless: true,
    viewport: { width: 1280, height: 720 },
    baseURL: 'http://localhost:3000',
    actionTimeout: 10000,
    navigationTimeout: 20000,
    // IgnoreHTTPSErrors: true,
    // Trace: 'on-first-retry',
  },
})

