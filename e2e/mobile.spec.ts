import { expect, test } from '@playwright/test'
import { Keypair } from '@solana/web3.js'
import { PhantomSim, installBrowseStub, installPhantomSim } from './phantom-sim'
import { airdrop, connection, freshAddress, solOf } from './helpers'

test('mobile: no provider shows Open in Phantom with a browse link', async ({ page }) => {
  await installBrowseStub(page)
  await page.goto('/')
  await expect(page.getByTestId('inspector-env')).toContainText('no provider')
  await expect(page.getByTestId('inspector-path')).toHaveAttribute('data-path', 'open-in-phantom')

  await page.getByTestId('sticky-connect').click()
  const sheet = page.getByTestId('connect-sheet')
  await expect(sheet.getByTestId('row-open-in-phantom')).toBeVisible()
  // Never a dead Install state on a phone.
  await expect(sheet).not.toContainText('Install')
  await sheet.getByTestId('row-open-in-phantom').click()

  await expect(sheet.getByTestId('preconnect')).toContainText('View your wallet address and balance')
  await expect(sheet.getByTestId('preconnect')).toContainText('Request approval for transactions')
  await expect(sheet.getByRole('button', { name: 'Cancel' })).toBeVisible()
  const link = sheet.getByTestId('open-in-phantom')
  await expect(link).toBeVisible()
  expect(await link.evaluate((el) => el.tagName)).toBe('A')
  await expect(link).toHaveAttribute('href', /^https:\/\/phantom\.(app|com)\/ul\/browse\/.+\?ref=/)

  // the sheet sits at the bottom of the phone screen, inside the viewport
  const box = (await sheet.boundingBox())!
  expect(box.x).toBeGreaterThanOrEqual(0)
  expect(box.x + box.width).toBeLessThanOrEqual(page.viewportSize()!.width)

  await link.click()
  await expect(page.getByText('Phantom in-app browser').first()).toBeVisible()
})

test('mobile: Path B connects and signs through the simulated Phantom, then confirms on localnet', async ({ page }) => {
  const sim = new PhantomSim(Keypair.generate())
  await airdrop(sim.address, 3)
  await installPhantomSim(page, sim, { mode: 'redirect' })

  await page.goto('/')
  await expect(page.getByTestId('cluster-chip')).toHaveAttribute('data-state', 'ok')
  await page.getByTestId('deeplink-connect').click()
  await expect(page.getByTestId('deeplink-opening')).toBeVisible()

  // Redirect round trip: phantom.app is answered by the simulator with a 302 to /phantom-callback.
  await expect(page.getByTestId('header-pill')).toBeVisible({ timeout: 20_000 })
  await expect(page.getByTestId('header-pill').getByTestId('address-pill')).toHaveAttribute('title', sim.address)
  expect(new URL(page.url()).pathname).toBe('/')
  expect(page.url()).not.toContain('phantom_encryption_public_key')
  const connectUrl = new URL(sim.seen[0]!)
  expect(connectUrl.searchParams.get('cluster')).toBe('devnet')
  expect(connectUrl.searchParams.get('redirect_link')).toMatch(/\/phantom-callback$/)

  const to = freshAddress()
  await page.getByTestId('recipient-input').fill(to)
  await page.getByTestId('amount-input').fill('0.25')
  await page.getByTestId('deeplink-sign').click()
  await expect(page.getByTestId('deeplink-done')).toBeVisible({ timeout: 30_000 })
  await expect(page.getByTestId('deeplink-explorer')).toHaveAttribute('href', /explorer\.solana\.com\/tx\//)

  expect(sim.seen[1]).toContain('/v1/signTransaction?')
  expect(sim.seen.some((u) => u.includes('signAndSend'))).toBe(false)
  expect(await solOf(to)).toBe(0.25)
  expect(await solOf(sim.address)).toBeLessThan(2.75)
  const sigText = await page.getByTestId('deeplink-done').getByTestId('address-pill').getAttribute('title')
  const status = await connection.getSignatureStatus(sigText!, { searchTransactionHistory: true })
  expect(status.value?.confirmationStatus).toMatch(/confirmed|finalized/)
})

test('mobile: a rejection in Phantom shows the error code', async ({ page }) => {
  const sim = new PhantomSim(Keypair.generate())
  await page.route(/^https:\/\/phantom\.(app|com)\/ul\/v1\/connect\?/, async (route) => {
    const res = sim.handleConnect(route.request().url())
    await route.fulfill({ status: 302, headers: { location: res.rejectRedirect } })
  })
  await page.goto('/')
  await page.getByTestId('deeplink-connect').click()
  await expect(page.getByTestId('deeplink-error')).toContainText('User rejected the request', { timeout: 20_000 })
  await expect(page.getByTestId('deeplink-error')).toContainText('4001')
  expect(page.url()).not.toContain('errorCode')
})
