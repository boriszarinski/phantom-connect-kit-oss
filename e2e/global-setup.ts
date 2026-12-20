import { execFileSync, spawn, type ChildProcess } from 'node:child_process'
import type { Server } from 'node:http'
import { join } from 'node:path'
import { PORTS, ROOT, RPC_URL, MOCK_RPC_URL, APP_URL } from '../scripts/ports.ts'

async function healthy(): Promise<boolean> {
  try {
    const r = await fetch(RPC_URL, { method: 'POST', signal: AbortSignal.timeout(3000), headers: { 'content-type': 'application/json' }, body: '{"jsonrpc":"2.0","id":1,"method":"getHealth"}' })
    return ((await r.json()) as { result?: string }).result === 'ok'
  } catch {
    return false
  }
}

async function waitFor(url: string, ms = 60_000): Promise<void> {
  const end = Date.now() + ms
  while (Date.now() < end) {
    try {
      if ((await fetch(url, { signal: AbortSignal.timeout(3000) })).ok) return
    } catch {
      /* not up yet */
    }
    await new Promise((r) => setTimeout(r, 300))
  }
  throw new Error(`timed out waiting for ${url}`)
}

/**
 * Starts the validator (scripts/localnet.sh start), the relay with the dev token faucet, the mock devnet-hash
 * RPC and the vite dev server. The teardown stops only what this setup started.
 */
export default async function globalSetup(): Promise<() => Promise<void>> {
  const validatorWasRunning = await healthy()
  let relay: Server | undefined
  let mock: Server | undefined
  let vite: ChildProcess | undefined
  const cleanup = async () => {
    if (vite?.pid) {
      try { process.kill(-vite.pid) } catch { /* already gone */ }
    }
    relay?.closeAllConnections()
    relay?.close()
    mock?.closeAllConnections()
    mock?.close()
    if (!validatorWasRunning) execFileSync('bash', ['scripts/localnet.sh', 'stop'], { cwd: ROOT, stdio: 'inherit', timeout: 45_000 })
    console.log(`e2e teardown done (vite ${PORTS.VITE_PORT}, relay ${PORTS.RELAY_PORT}, mock ${PORTS.MOCK_RPC_PORT} stopped)`)
  }
  try {
    execFileSync('bash', ['scripts/localnet.sh', 'start'], { cwd: ROOT, stdio: 'inherit', timeout: 240_000 })
    process.env.ENABLE_DEV_FAUCET = '1'
    const { startRelay } = await import('../scripts/explorer-relay.ts')
    const { startMockRpc } = await import('../scripts/mock-rpc.ts')
    relay = await startRelay()
    mock = await startMockRpc()
    vite = spawn(join(ROOT, 'node_modules/.bin/vite'), ['--mode', 'localnet'], {
      cwd: ROOT, env: { ...process.env, VITE_MOCK_RPC_URL: MOCK_RPC_URL }, stdio: 'ignore', detached: true,
    })
    await waitFor(APP_URL)
    return cleanup
  } catch (error) {
    await cleanup()
    throw error
  }
}
