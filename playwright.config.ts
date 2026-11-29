import { defineConfig } from '@playwright/test'
const suite =
  process.env.TEST_SUITE === 'api'
    ? 'api'
    : process.env.TEST_SUITE === 'e2e'
      ? 'e2e'
      : 'all'
export default defineConfig({
  testDir: './tests',
  outputDir: `test-results/${suite}`,
  fullyParallel: false,
  workers: 1,
  retries: process.env.CI ? 1 : 0,
  timeout: 30000,
  reporter: [
    ['list'],
    ['html', { open: 'never', outputFolder: `playwright-report/${suite}` }],
    ['junit', { outputFile: `test-results/${suite}/results.xml` }],
  ],
  use: {
    baseURL: process.env.BASE_URL || 'http://app-test:3000',
    trace: 'retain-on-failure',
    screenshot: 'only-on-failure',
    video: 'retain-on-failure',
  },
  projects: [
    { name: 'api', testMatch: 'api/**/*.spec.ts' },
    {
      name: 'chromium',
      testMatch: 'e2e/**/*.spec.ts',
      use: { browserName: 'chromium' },
    },
  ],
})
