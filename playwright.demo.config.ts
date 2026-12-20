import { defineConfig } from '@playwright/test'
import { PREVIEW_URL } from './scripts/ports.ts'

// Run by scripts/demo-video.sh, which starts localnet, the relay, the mock RPC and a vite preview first.
export default defineConfig({
  testDir: 'e2e',
  testMatch: /demo\.spec\.ts/,
  workers: 1,
  fullyParallel: false,
  timeout: 180_000,
  reporter: [['list']],
  use: { baseURL: PREVIEW_URL, launchOptions: { slowMo: 350 } },
  projects: [{ name: 'demo' }],
})
