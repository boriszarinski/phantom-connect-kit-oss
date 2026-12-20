import { defineConfig, devices } from '@playwright/test'
import { APP_URL } from './scripts/ports.ts'

const IPHONE_UA = 'Mozilla/5.0 (iPhone; CPU iPhone OS 17_5 like Mac OS X) AppleWebKit/605.1.15 (KHTML, like Gecko) Version/17.5 Mobile/15E148 Safari/604.1'

// Prefer the iPhone 15 descriptor when this Playwright version has it, else set viewport and UA by hand.
const phone = Object.keys(devices).includes('iPhone 15')
  ? devices['iPhone 15']
  : { viewport: { width: 390, height: 844 }, userAgent: IPHONE_UA, deviceScaleFactor: 3, isMobile: true, hasTouch: true }

export default defineConfig({
  testDir: 'e2e',
  globalSetup: './e2e/global-setup.ts',
  workers: 1,
  fullyParallel: false,
  retries: 0,
  timeout: 60_000,
  expect: { timeout: 15_000 },
  reporter: [['list']],
  use: { baseURL: APP_URL, trace: 'off', screenshot: 'only-on-failure' },
  projects: [
    {
      name: 'desktop',
      testMatch: /(desktop|guard)\.spec\.ts/,
      use: { ...devices['Desktop Chrome'], viewport: { width: 1280, height: 800 } },
    },
    {
      name: 'mobile',
      testMatch: /mobile\.spec\.ts/,
      // The iPhone descriptor defaults to WebKit. Only Chromium is installed here, so keep Chromium and the iPhone UA.
      use: { ...phone, defaultBrowserType: 'chromium' },
    },
  ],
})
