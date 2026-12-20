import { expect, test } from '@playwright/test'
import { GENESIS_HASHES } from '../src/shared/cluster'
import { MOCK_RPC_URL } from '../scripts/ports.ts'

test('guard: an RPC with the devnet genesis hash is refused on localnet', async ({ page, request }) => {
  // The mock server really answers getGenesisHash with the devnet hash.
  const r = await request.post(MOCK_RPC_URL, { data: { jsonrpc: '2.0', id: 1, method: 'getGenesisHash' } })
  expect((await r.json()).result).toBe(GENESIS_HASHES.devnet)

  await page.goto('/')
  await page.getByTestId('header-connect').click()
  await page.getByTestId('row-Demo Wallet').click()
  await expect(page.getByTestId('state-connected')).toBeVisible()
  await page.getByRole('button', { name: 'Done' }).click()
  await expect(page.getByTestId('cluster-chip')).toHaveAttribute('data-state', 'ok')

  await page.getByTestId('rpc-mock').click()
  await expect(page.getByTestId('cluster-chip')).toHaveAttribute('data-state', 'bad')
  const banner = page.getByTestId('guard-banner')
  await expect(banner).toContainText('Refusing to sign')
  await expect(banner).toContainText('devnet')
  await expect(page.getByTestId('send-button')).toBeDisabled()
  await expect(page.getByTestId('deeplink-sign')).toBeDisabled()

  await page.getByTestId('rpc-reset').click()
  await expect(page.getByTestId('cluster-chip')).toHaveAttribute('data-state', 'ok')
  await expect(banner).toHaveCount(0)
})

test('guard: starting on the refused RPC never registers the Demo Wallet', async ({ page }) => {
  await page.addInitScript((url) => sessionStorage.setItem('pck-lab-cluster', JSON.stringify({ cluster: 'localnet', rpcUrl: url })), MOCK_RPC_URL)
  await page.goto('/')
  await expect(page.getByTestId('cluster-chip')).toHaveAttribute('data-state', 'bad')
  await page.getByTestId('header-connect').click()
  await expect(page.getByTestId('connect-sheet')).toBeVisible()
  await expect(page.getByTestId('row-Demo Wallet')).toHaveCount(0)
})

test('guard: choosing devnet on a local RPC is refused too', async ({ page }) => {
  await page.goto('/')
  await page.getByTestId('cluster-select').selectOption('devnet')
  await page.getByTestId('rpc-input').fill('http://127.0.0.1:28899')
  await page.getByTestId('rpc-apply').click()
  await expect(page.getByTestId('guard-verdict')).toHaveAttribute('data-ok', 'false')
  await expect(page.getByTestId('guard-banner')).toContainText('expects devnet')
})
