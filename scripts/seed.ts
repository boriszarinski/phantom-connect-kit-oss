/**
 * Seeds the local validator: a payer key, a demo SPL mint, some demo tokens for the dev faucet.
 * Writes .localnet/state.json (addresses only, never keys) and .env.localnet (public VITE_* values).
 * Keys live in .localnet/keys (mode 0600, gitignored). Safe to run twice.
 */
import { createMint, getOrCreateAssociatedTokenAccount, mintTo } from '@solana/spl-token'
import { Connection, Keypair, LAMPORTS_PER_SOL } from '@solana/web3.js'
import { chmodSync, existsSync, mkdirSync, readFileSync, writeFileSync } from 'node:fs'
import { join } from 'node:path'
import { GENESIS_HASHES } from '../src/shared/cluster.ts'
import { RELAY_URL, ROOT, RPC_URL } from './ports.ts'

const dir = join(ROOT, '.localnet')
const keys = join(dir, 'keys')
mkdirSync(keys, { recursive: true, mode: 0o700 })

/** Loads a keypair file or creates one (mode 0600). Paths are inside the repo's .localnet only. */
function loadOrCreate(name: string): Keypair {
  const file = join(keys, name)
  if (existsSync(file)) return Keypair.fromSecretKey(Uint8Array.from(JSON.parse(readFileSync(file, 'utf8')) as number[]))
  const kp = Keypair.generate()
  writeFileSync(file, JSON.stringify(Array.from(kp.secretKey)), { mode: 0o600 })
  chmodSync(file, 0o600)
  return kp
}

async function main() {
  const connection = new Connection(RPC_URL, 'confirmed')
  const genesis = await connection.getGenesisHash()
  if (Object.values(GENESIS_HASHES).includes(genesis as never)) throw new Error(`Refusing to seed: ${RPC_URL} reports a public genesis hash.`)

  const payer = loadOrCreate('payer.json')
  const mintKp = loadOrCreate('demo-mint.json')

  const balance = await connection.getBalance(payer.publicKey)
  if (balance < 5 * LAMPORTS_PER_SOL) {
    const sig = await connection.requestAirdrop(payer.publicKey, 100 * LAMPORTS_PER_SOL)
    const bh = await connection.getLatestBlockhash('confirmed')
    await connection.confirmTransaction({ signature: sig, ...bh }, 'confirmed')
  }

  // The ledger may have been reset while the key files stayed: only create the mint when it is gone.
  const existing = await connection.getAccountInfo(mintKp.publicKey)
  if (!existing) await createMint(connection, payer, payer.publicKey, null, 6, mintKp)
  const ata = await getOrCreateAssociatedTokenAccount(connection, payer, mintKp.publicKey, payer.publicKey)
  if (ata.amount < 1_000_000n * 1_000_000n / 2n) await mintTo(connection, payer, mintKp.publicKey, ata.address, payer, 1_000_000n * 1_000_000n)

  const state = {
    rpcUrl: RPC_URL,
    genesisHash: genesis,
    faucetAddress: payer.publicKey.toBase58(),
    demoMint: mintKp.publicKey.toBase58(),
    decimals: 6,
    note: 'Addresses only. Keys are in .localnet/keys and never leave this folder.',
  }
  writeFileSync(join(dir, 'state.json'), JSON.stringify(state, null, 2) + '\n')

  // Public values only. The Demo Wallet is on here because this file is for the local chain.
  const env = [
    '# Written by scripts/seed.ts. Public values only. Gitignored.',
    'VITE_CLUSTER=localnet',
    `VITE_RPC_URL=${RPC_URL}`,
    `VITE_RELAY_URL=${RELAY_URL}`,
    'VITE_ENABLE_BURNER=1',
    `VITE_DEMO_MINT=${state.demoMint}`,
    '',
  ].join('\n')
  writeFileSync(join(ROOT, '.env.localnet'), env)

  console.log(`seeded: demo mint ${state.demoMint}, faucet ${state.faucetAddress}`)
}

main().catch((e: unknown) => {
  console.error('seed failed:', e instanceof Error ? e.message : e)
  process.exit(1)
})
