/**
 * Demo video recorder (project "demo", run by npm run demo:video). Two recorded contexts:
 * desktop 1280x720 then a phone 390x844. Everything runs against the local validator. Wallets are
 * simulated: the Demo Wallet on the desktop, a Phantom simulator on the phone.
 */
import { test, type Browser, type Page } from '@playwright/test'
import { Keypair } from '@solana/web3.js'
import { mkdirSync, renameSync } from 'node:fs'
import { join } from 'node:path'
import { PREVIEW_URL, ROOT } from '../scripts/ports.ts'
import { caption, installCaptions } from './captions'
import { airdrop, freshAddress } from './helpers'
import { PhantomSim, installBrowseStub, installPhantomSim } from './phantom-sim'

const RAW = join(ROOT, 'test-results', 'demo-raw')
const MEDIA = join(ROOT, 'docs', 'media')
const ANDROID_UA = 'Mozilla/5.0 (Linux; Android 14; Pixel 8) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/126.0.0.0 Mobile Safari/537.36'

mkdirSync(RAW, { recursive: true })
mkdirSync(MEDIA, { recursive: true })

const shot = (page: Page, name: string) => page.screenshot({ path: join(MEDIA, `${name}.png`) })
const hold = (page: Page, ms: number) => page.waitForTimeout(ms)

async function finishVideo(page: Page, name: string): Promise<void> {
  const video = page.video()
  await page.context().close()
  if (video) renameSync(await video.path(), join(RAW, `${name}.webm`))
}

async function say(page: Page, text: string, ms = 2600) {
  await caption(page, text)
  await hold(page, ms)
}

test('demo: desktop segment', async ({ browser }: { browser: Browser }) => {
  test.setTimeout(180_000)
  const context = await browser.newContext({
    baseURL: PREVIEW_URL,
    viewport: { width: 1280, height: 720 },
    recordVideo: { dir: RAW, size: { width: 1280, height: 720 } },
  })
  await installCaptions(context)
  const page = await context.newPage()

  await page.goto('/')
  await page.getByTestId('cluster-chip').waitFor()
  await say(page, 'Wallet Lab: one connect button for desktop, phone and a local validator', 3200)
  await shot(page, '01-wallet-lab')
  await page.getByTestId('path-inspector').scrollIntoViewIfNeeded()
  await say(page, 'Path inspector: desktop, no Phantom, so the test wallet on localnet is chosen', 3600)

  await page.getByTestId('header-connect').click()
  await say(page, 'Connect sheet: Phantom is tagged Install here, Demo Wallet is the localnet test wallet', 3200)
  await shot(page, '02-connect-sheet')
  await page.getByTestId('row-Demo Wallet').click()
  await page.getByTestId('state-connected').waitFor()
  await say(page, 'Connected: an address pill, and the badge says this is a simulated wallet', 2600)
  await shot(page, '03-connected')
  await page.getByRole('button', { name: 'Done' }).click()

  await page.getByTestId('guard-verdict').scrollIntoViewIfNeeded()
  await say(page, 'Cluster chip is green: the RPC genesis hash is not mainnet, devnet or testnet', 3200)
  await page.getByTestId('rpc-mock').click()
  await page.getByTestId('guard-banner').waitFor()
  await say(page, 'Flip the RPC to a mock server that reports the devnet hash: the guard refuses to sign', 3600)
  await shot(page, '04-guard-refused')
  await page.getByTestId('rpc-reset').click()
  await page.locator('[data-testid=cluster-chip][data-state=ok]').waitFor()
  await say(page, 'Flip back: green again', 1600)

  await page.getByTestId('siws-button').scrollIntoViewIfNeeded()
  await caption(page, 'Sign-In-With-Solana: the wallet signs a message, the page verifies it')
  await page.getByTestId('siws-button').click()
  await page.locator('[data-testid=siws-verdict][data-ok=true]').waitFor()
  await hold(page, 2200)
  await shot(page, '05-sign-in')
  await say(page, 'Signature verified, nonce burned. Replaying it is refused', 1800)
  await page.getByTestId('siws-replay').click()
  await hold(page, 1800)

  await page.getByTestId('airdrop-button').scrollIntoViewIfNeeded()
  await say(page, 'Fund the test wallet from the local faucet', 1200)
  await page.getByTestId('airdrop-button').click()
  await page.getByTestId('balance-you').filter({ hasText: '2.0000' }).waitFor({ timeout: 20_000 })
  await page.getByTestId('recipient-input').fill(freshAddress())
  await say(page, 'Send 0.5 SOL: the wallet signs only, this page submits the bytes to the local RPC', 2600)
  await page.getByTestId('send-button').click()
  await page.getByTestId('send-result').waitFor({ timeout: 30_000 })
  await say(page, 'Confirmed on chain: both balances changed and the explorer link goes through the relay', 3600)
  await shot(page, '06-send-confirmed')
  await caption(page, '')
  await finishVideo(page, 'desktop')
})

test('demo: phone segment', async ({ browser }: { browser: Browser }) => {
  test.setTimeout(180_000)
  const sim = new PhantomSim(Keypair.generate())
  await airdrop(sim.address, 3)
  const context = await browser.newContext({
    baseURL: PREVIEW_URL,
    viewport: { width: 390, height: 844 },
    userAgent: ANDROID_UA,
    isMobile: true,
    hasTouch: true,
    deviceScaleFactor: 2,
    recordVideo: { dir: RAW, size: { width: 390, height: 844 } },
  })
  await installCaptions(context)
  const page = await context.newPage()
  await installBrowseStub(page)
  await installPhantomSim(page, sim, { mode: 'approve-page' })

  await page.goto('/')
  await page.getByTestId('cluster-chip').waitFor()
  await say(page, 'A phone with no Phantom provider: Android, no provider', 3200)
  await shot(page, '07-mobile-inspector')

  await page.getByTestId('sticky-connect').tap()
  await say(page, 'The connect sheet leads with Open in Phantom, no dead Install row', 3000)
  await shot(page, '08-mobile-sheet')
  await page.getByTestId('row-open-in-phantom').tap()
  await say(page, 'Before leaving, the sheet says in plain words what Phantom will ask', 3400)
  await shot(page, '09-mobile-preconnect')
  await page.getByTestId('open-in-phantom').tap()
  await page.getByText('Phantom in-app browser').first().waitFor()
  await say(page, 'Stub of the Phantom in-app browser: there Phantom injects its provider and the normal connect works', 4200)
  await shot(page, '10-mobile-in-app-stub')
  await page.locator('#back').tap()
  await page.getByTestId('cluster-chip').waitFor()

  await page.getByTestId('deeplink-connect').scrollIntoViewIfNeeded()
  await say(page, 'Or stay in this browser: Connect with deeplink', 2000)
  await page.getByTestId('deeplink-connect').tap()
  await page.getByTestId('deeplink-opening').waitFor()
  await say(page, 'Opening Phantom...', 700)
  await page.locator('#approve').waitFor()
  await say(page, 'Simulated Phantom approve page (encrypted v1/connect request)', 2800)
  await shot(page, '11-mobile-phantom-sim')
  await page.locator('#approve').tap()
  await page.getByTestId('header-pill').waitFor({ timeout: 20_000 })
  await say(page, 'Back in the app: connected with the address Phantom returned', 2600)

  await page.getByTestId('recipient-input').fill(freshAddress())
  await page.getByTestId('amount-input').fill('0.25')
  await page.getByTestId('deeplink-sign').scrollIntoViewIfNeeded()
  await say(page, 'Sign via Phantom: v1/signTransaction, sign only', 1800)
  await page.getByTestId('deeplink-sign').tap()
  await page.locator('#approve').waitFor()
  await say(page, 'Simulated Phantom signs the transfer', 2400)
  await page.locator('#approve').tap()
  await page.getByTestId('deeplink-done').waitFor({ timeout: 30_000 })
  await page.getByTestId('deeplink-done').scrollIntoViewIfNeeded()
  await say(page, 'Phantom returned the signed bytes, the page sent them to localnet: confirmed', 4200)
  await shot(page, '12-mobile-confirmed')
  await caption(page, '')
  await finishVideo(page, 'mobile')
})
