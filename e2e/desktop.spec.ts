import { expect, test } from '@playwright/test'
import { PublicKey } from '@solana/web3.js'
import { getAssociatedTokenAddressSync } from '@solana/spl-token'
import { readFileSync } from 'node:fs'
import { join } from 'node:path'
import { ROOT } from '../scripts/ports.ts'
import { connection, freshAddress, solOf } from './helpers'

const state = JSON.parse(readFileSync(join(ROOT, '.localnet', 'state.json'), 'utf8')) as { demoMint: string }

test('desktop: Demo Wallet connects, airdrops, sends sign-only and balances change', async ({ page }) => {
  await page.goto('/')
  await expect(page.getByTestId('inspector-env')).toContainText('Desktop, no Phantom')
  await expect(page.getByTestId('inspector-path')).toHaveAttribute('data-path', 'demo-wallet')
  await expect(page.getByTestId('cluster-chip')).toHaveAttribute('data-state', 'ok')

  await page.getByTestId('header-connect').click()
  await expect(page.getByTestId('row-Phantom')).toContainText('Install')
  await page.getByTestId('row-Demo Wallet').click()
  await expect(page.getByTestId('state-connected')).toBeVisible()
  await page.getByRole('button', { name: 'Done' }).click()
  await expect(page.getByTestId('sim-badge')).toHaveText('Simulated wallet')
  await expect(page.getByTestId('header-pill')).toBeVisible()
  const fullAddress = (await page.getByTestId('header-pill').getByTestId('address-pill').getAttribute('title')) as string

  await page.getByTestId('airdrop-button').click()
  await expect.poll(() => solOf(fullAddress), { timeout: 20_000 }).toBeGreaterThanOrEqual(2)
  await expect(page.getByTestId('balance-you')).toHaveText('2.0000', { timeout: 20_000 })

  const to = freshAddress()
  await page.getByTestId('recipient-input').fill(to)
  await page.getByTestId('amount-input').fill('0.5')
  await page.getByTestId('send-button').click()
  await expect(page.getByTestId('send-result')).toBeVisible({ timeout: 30_000 })
  await expect(page.getByTestId('explorer-link')).toHaveAttribute('href', /explorer\.solana\.com\/tx\/.+\?cluster=custom&customUrl=/)

  expect(await solOf(to)).toBe(0.5)
  const sender = await solOf(fullAddress)
  expect(sender).toBeLessThan(1.5)
  expect(sender).toBeGreaterThan(1.49)
  await expect(page.getByTestId('before-after')).toContainText('recipient 0.0000 to 0.5000')
})

test('desktop: Sign-In-With-Solana verifies and a replay is refused', async ({ page }) => {
  await page.goto('/')
  await page.getByTestId('header-connect').click()
  await page.getByTestId('row-Demo Wallet').click()
  await expect(page.getByTestId('state-connected')).toBeVisible()
  await page.getByRole('button', { name: 'Done' }).click()
  await page.getByTestId('siws-button').click()
  await expect(page.getByTestId('siws-message')).toContainText('wants you to sign in with your Solana account')
  await expect(page.getByTestId('siws-message')).toContainText('Cluster: localnet')
  await expect(page.getByTestId('siws-verdict')).toHaveAttribute('data-ok', 'true')
  await page.getByTestId('siws-replay').click()
  await expect(page.getByTestId('siws-replay-result')).toContainText('already used')
})

test('desktop: demo SPL token faucet and transfer', async ({ page }) => {
  await page.goto('/')
  await page.getByTestId('header-connect').click()
  await page.getByTestId('row-Demo Wallet').click()
  await expect(page.getByTestId('state-connected')).toBeVisible()
  await page.getByRole('button', { name: 'Done' }).click()
  await page.getByTestId('airdrop-button').click()
  await page.getByTestId('asset-select').selectOption('token')
  await page.getByTestId('faucet-button').click()
  await expect(page.getByTestId('balance-you')).toHaveText('100.00', { timeout: 20_000 })
  const to = freshAddress()
  await page.getByTestId('recipient-input').fill(to)
  await page.getByTestId('amount-input').fill('10')
  await page.getByTestId('send-button').click()
  await expect(page.getByTestId('send-result')).toBeVisible({ timeout: 30_000 })
  const ata = getAssociatedTokenAddressSync(new PublicKey(state.demoMint), new PublicKey(to))
  const bal = await connection.getTokenAccountBalance(ata)
  expect(bal.value.uiAmount).toBe(10)
})
