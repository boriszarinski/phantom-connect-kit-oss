import { describe, expect, it } from 'vitest'
import {
  GENESIS_HASHES,
  assertClusterMatches,
  getClusterConfig,
  isLoopbackUrl,
  shortGenesis,
  signingBlockedReason,
  type Cluster,
} from './cluster'
import { mockConnection } from '../test-utils'

describe('cluster guard table', () => {
  const LOCAL = 'LocalGenesisHashThatIsNotPublic1111111111111111'
  const cases: { name: string; cluster: Cluster; genesis: string; endpoint?: string; ok: boolean; reason?: RegExp }[] = [
    { name: 'localnet with a local genesis on loopback', cluster: 'localnet', genesis: LOCAL, ok: true },
    { name: 'localnet on localhost', cluster: 'localnet', genesis: LOCAL, endpoint: 'http://localhost:28899', ok: true },
    { name: 'localnet refused when genesis is devnet', cluster: 'localnet', genesis: GENESIS_HASHES.devnet, ok: false, reason: /devnet/ },
    { name: 'localnet refused when genesis is mainnet', cluster: 'localnet', genesis: GENESIS_HASHES['mainnet-beta'], ok: false, reason: /mainnet-beta/ },
    { name: 'localnet refused when genesis is testnet', cluster: 'localnet', genesis: GENESIS_HASHES.testnet, ok: false, reason: /testnet/ },
    { name: 'localnet refused on a non-loopback host', cluster: 'localnet', genesis: LOCAL, endpoint: 'https://rpc.example.com', ok: false, reason: /127\.0\.0\.1/ },
    { name: 'localnet refused on a LAN address', cluster: 'localnet', genesis: LOCAL, endpoint: 'http://192.168.1.20:8899', ok: false, reason: /127\.0\.0\.1/ },
    { name: 'devnet with the devnet hash', cluster: 'devnet', genesis: GENESIS_HASHES.devnet, endpoint: 'https://api.devnet.solana.com', ok: true },
    { name: 'devnet page on a mainnet RPC', cluster: 'devnet', genesis: GENESIS_HASHES['mainnet-beta'], endpoint: 'https://api.mainnet-beta.solana.com', ok: false, reason: /devnet/ },
    { name: 'mainnet with the mainnet hash', cluster: 'mainnet-beta', genesis: GENESIS_HASHES['mainnet-beta'], endpoint: 'https://api.mainnet-beta.solana.com', ok: true },
    { name: 'mainnet page on a local RPC', cluster: 'mainnet-beta', genesis: LOCAL, ok: false, reason: /mainnet-beta/ },
  ]
  for (const c of cases) {
    it(c.name, async () => {
      const { connection } = mockConnection({ genesis: c.genesis, endpoint: c.endpoint })
      const r = await assertClusterMatches(connection, c.cluster)
      expect(r.ok).toBe(c.ok)
      expect(r.cluster).toBe(c.cluster)
      expect(r.genesisHash).toBe(c.genesis)
      if (c.reason) expect(r.reason).toMatch(c.reason)
      if (c.ok) expect(r.reason).toBeUndefined()
    })
  }

  it('fails closed when the RPC is unreachable', async () => {
    const { connection } = mockConnection({ failGenesis: true })
    const r = await assertClusterMatches(connection, 'localnet')
    expect(r.ok).toBe(false)
    expect(r.reason).toMatch(/unreachable/)
  })
})

describe('getClusterConfig', () => {
  it('defaults to localnet on the repo rpc port', () => {
    const c = getClusterConfig({ env: {} })
    expect(c.cluster).toBe('localnet')
    expect(c.rpcUrl).toBe('http://127.0.0.1:28899')
  })
  it('reads VITE_CLUSTER and VITE_RPC_URL', () => {
    const c = getClusterConfig({ env: { VITE_CLUSTER: 'devnet', VITE_RPC_URL: 'https://rpc.example/dev' } })
    expect(c.cluster).toBe('devnet')
    expect(c.rpcUrl).toBe('https://rpc.example/dev')
    expect(c.explorerTx('SIG')).toBe('https://explorer.solana.com/tx/SIG?cluster=devnet')
  })
  it('ignores an unknown VITE_CLUSTER', () => {
    expect(getClusterConfig({ env: { VITE_CLUSTER: 'nope' } }).cluster).toBe('localnet')
  })
  it('points localnet explorer links through the relay', () => {
    const c = getClusterConfig({ env: { VITE_RELAY_URL: 'http://127.0.0.1:28877' } })
    expect(c.explorerTx('SIG')).toBe('https://explorer.solana.com/tx/SIG?cluster=custom&customUrl=http%3A%2F%2F127.0.0.1%3A28877')
    expect(c.explorerAddr('ADDR')).toContain('/address/ADDR?cluster=custom')
  })
  it('mainnet links carry no cluster param', () => {
    expect(getClusterConfig({ cluster: 'mainnet-beta', env: {} }).explorerTx('S')).toBe('https://explorer.solana.com/tx/S')
  })
  it('override wins over the env', () => {
    expect(getClusterConfig({ cluster: 'devnet', env: { VITE_CLUSTER: 'localnet' } }).cluster).toBe('devnet')
  })
})

describe('helpers', () => {
  it('isLoopbackUrl', () => {
    for (const u of ['http://127.0.0.1:1', 'http://localhost', 'http://[::1]:8899', 'http://127.1.2.3']) expect(isLoopbackUrl(u)).toBe(true)
    for (const u of ['https://api.devnet.solana.com', 'http://10.0.0.1', 'not a url', 'http://127.0.0.1.evil.com']) expect(isLoopbackUrl(u)).toBe(false)
  })
  it('shortGenesis', () => {
    expect(shortGenesis(GENESIS_HASHES.devnet)).toBe('EtWT...rZBG')
  })
  it('mainnet signing needs the explicit flag', () => {
    expect(signingBlockedReason('mainnet-beta', {})).toMatch(/VITE_ALLOW_MAINNET/)
    expect(signingBlockedReason('mainnet-beta', { VITE_ALLOW_MAINNET: '1' })).toBeUndefined()
    expect(signingBlockedReason('devnet', {})).toBeUndefined()
  })
})
