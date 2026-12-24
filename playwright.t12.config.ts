import { defineConfig } from '@playwright/test'

/**
 * Dedicated T12 browser E2E configuration.
 * Starts a synthetic local Supabase-compatible stub and a production
 * Next.js build wired to that stub. Uses synthetic identities only;
 * never connects to a real Supabase project.
 */
const APP_ORIGIN = 'http://localhost:3100'
const STUB_URL = 'http://127.0.0.1:54329'

export default defineConfig({
  testDir: './tests/e2e',
  testMatch: 'rating-interaction.test.ts',
  timeout: 30000,
  expect: { timeout: 7000 },
  retries: 0,
  fullyParallel: false,
  workers: 1,
  reporter: [['list']],
  use: {
    browserName: 'chromium',
    headless: true,
    viewport: { width: 1280, height: 720 },
    baseURL: APP_ORIGIN,
    actionTimeout: 10000,
    navigationTimeout: 25000,
  },
  webServer: [
    {
      command: 'node tests/e2e/rating-supabase-stub.mjs',
      url: `${STUB_URL}/health`,
      reuseExistingServer: true,
      timeout: 30000,
    },
    {
      command: 'npm run build && PORT=3100 npm run start',
      url: APP_ORIGIN,
      reuseExistingServer: false,
      timeout: 240000,
      env: {
        NEXT_PUBLIC_SUPABASE_URL: STUB_URL,
        NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY: 'stub-publishable-key',
        SUPABASE_SERVICE_ROLE_KEY: 'stub-service-role-key',
        APP_ORIGIN,
        NEXT_PUBLIC_APP_URL: APP_ORIGIN,
      },
    },
  ],
})
