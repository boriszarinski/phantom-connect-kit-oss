import type { Connection } from '@solana/web3.js'

/** The clusters this kit knows. Phantom itself only supports devnet, testnet and mainnet-beta. */
export type Cluster = 'localnet' | 'devnet' | 'mainnet-beta'

/** Genesis hashes of the public clusters (verified against the live RPCs when this repo was built). */
export const GENESIS_HASHES = {
  'mainnet-beta': '5eykt4UsFv8P8NJdTREpY1vzqKqZKvdpKuc147dw2N9d',
  devnet: 'EtWTRABZaYq6iMfeYKouRu166VU2xqa1wcaWoxPkrZBG',
  testnet: '4uhcVJyU9pJkvQyS88uRDiswHXSCkY3zQawwpjk2NsNY',
} as const

export const CLUSTERS: readonly Cluster[] = ['localnet', 'devnet', 'mainnet-beta']

type Env = Record<string, string | undefined>
const viteEnv = (): Env => ((import.meta as unknown as { env?: Env }).env ?? {}) as Env

export interface ClusterConfig {
  cluster: Cluster
  rpcUrl: string
  explorerTx(sig: string): string
  explorerAddr(addr: string): string
}

export interface ClusterOverride {
  cluster?: Cluster
  rpcUrl?: string
  /** Defaults to import.meta.env, passed in by tests. */
  env?: Env
}

export function isCluster(value: unknown): value is Cluster {
  return value === 'localnet' || value === 'devnet' || value === 'mainnet-beta'
}

const PUBLIC_RPC: Record<Exclude<Cluster, 'localnet'>, string> = {
  devnet: 'https://api.devnet.solana.com',
  'mainnet-beta': 'https://api.mainnet-beta.solana.com',
}

/**
 * Cluster, RPC URL and explorer links from VITE_CLUSTER (default localnet), VITE_RPC_URL (optional)
 * and VITE_RELAY_URL. An override (the runtime dropdown in the Wallet Lab) wins over the env.
 */
export function getClusterConfig(override: ClusterOverride = {}): ClusterConfig {
  const env = override.env ?? viteEnv()
  const fromEnv = env.VITE_CLUSTER
  const cluster: Cluster = override.cluster ?? (isCluster(fromEnv) ? fromEnv : 'localnet')
  const localPort = env.VITE_RPC_PORT ?? '28899'
  const defaultRpc = cluster === 'localnet' ? `http://127.0.0.1:${localPort}` : PUBLIC_RPC[cluster]
  const rpcUrl = override.rpcUrl ?? (env.VITE_RPC_URL || defaultRpc)
  const relayUrl = env.VITE_RELAY_URL || `http://127.0.0.1:${env.VITE_RELAY_PORT ?? '28877'}`

  const suffix = (): string => {
    if (cluster === 'localnet') return `?cluster=custom&customUrl=${encodeURIComponent(relayUrl)}`
    if (cluster === 'devnet') return '?cluster=devnet'
    return ''
  }
  return {
    cluster,
    rpcUrl,
    explorerTx: (sig) => `https://explorer.solana.com/tx/${sig}${suffix()}`,
    explorerAddr: (addr) => `https://explorer.solana.com/address/${addr}${suffix()}`,
  }
}

const LOOPBACK = /^(localhost|127(\.\d{1,3}){3}|\[?::1\]?)$/i

/** True for localhost, 127.x.x.x and ::1, the only hosts a localnet RPC may use. */
export function isLoopbackUrl(url: string): boolean {
  try {
    return LOOPBACK.test(new URL(url).hostname)
  } catch {
    return false
  }
}

/** Short form of a genesis hash for the chip, e.g. EtWT...rZBG. */
export function shortGenesis(hash: string): string {
  return hash.length > 10 ? `${hash.slice(0, 4)}...${hash.slice(-4)}` : hash
}

export interface GuardResult {
  ok: boolean
  cluster: Cluster
  genesisHash: string
  reason?: string
}

/**
 * Compares what the RPC says it is (getGenesisHash) with what the page says it expects.
 * - devnet and mainnet-beta: the genesis hash must be the public one.
 * - localnet: the genesis hash must NOT equal any public cluster, and the RPC host must be loopback.
 */
export async function assertClusterMatches(connection: Connection, cluster: Cluster): Promise<GuardResult> {
  let genesisHash = ''
  try {
    genesisHash = await connection.getGenesisHash()
  } catch (e) {
    return { ok: false, cluster, genesisHash, reason: `RPC unreachable: ${(e as Error).message}` }
  }
  if (cluster === 'localnet') {
    const publicName = (Object.keys(GENESIS_HASHES) as (keyof typeof GENESIS_HASHES)[]).find(
      (k) => GENESIS_HASHES[k] === genesisHash,
    )
    if (publicName) {
      return { ok: false, cluster, genesisHash, reason: `This RPC is ${publicName}, not a local validator. Refusing to sign.` }
    }
    if (!isLoopbackUrl(connection.rpcEndpoint)) {
      return { ok: false, cluster, genesisHash, reason: 'A localnet RPC must be on 127.0.0.1 or localhost. Refusing to sign.' }
    }
    return { ok: true, cluster, genesisHash }
  }
  const expected = GENESIS_HASHES[cluster]
  if (genesisHash !== expected) {
    return { ok: false, cluster, genesisHash, reason: `The page expects ${cluster} but this RPC reports a different genesis hash. Refusing to sign.` }
  }
  return { ok: true, cluster, genesisHash }
}

/** Mainnet is the least friendly default: signing there needs VITE_ALLOW_MAINNET=1. */
export function mainnetSigningAllowed(env: Env = viteEnv()): boolean {
  return env.VITE_ALLOW_MAINNET === '1'
}

/** A reason to block signing even when the genesis guard is green, or undefined. */
export function signingBlockedReason(cluster: Cluster, env: Env = viteEnv()): string | undefined {
  if (cluster === 'mainnet-beta' && !mainnetSigningAllowed(env)) {
    return 'Signing on mainnet-beta is off. Set VITE_ALLOW_MAINNET=1 to enable it.'
  }
  return undefined
}
