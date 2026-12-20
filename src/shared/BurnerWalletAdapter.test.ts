import { Keypair, SystemProgram, Transaction } from '@solana/web3.js'
import nacl from 'tweetnacl'
import { describe, expect, it } from 'vitest'
import { GENESIS_HASHES } from './cluster'
import { BURNER_STORAGE_KEY, BurnerWalletAdapter, createBurnerIfAllowed } from './BurnerWalletAdapter'
import { MemoryStorage, mockConnection } from '../test-utils'

const tx = (from: Keypair) => {
  const t = new Transaction().add(SystemProgram.transfer({ fromPubkey: from.publicKey, toPubkey: Keypair.generate().publicKey, lamports: 5 }))
  t.feePayer = from.publicKey
  t.recentBlockhash = Keypair.generate().publicKey.toBase58()
  return t
}

describe('BurnerWalletAdapter signing', () => {
  it('is named Demo Wallet and connects with a per-tab key', async () => {
    const storage = new MemoryStorage()
    const a = new BurnerWalletAdapter({ storage })
    expect(a.name).toBe('Demo Wallet')
    expect(a.publicKey).toBeNull()
    await a.connect()
    expect(a.connected).toBe(true)
    expect(a.publicKey?.toBase58()).toBe(a.address)
    // the same tab (same storage) keeps the same key; a new tab gets a new one
    expect(new BurnerWalletAdapter({ storage }).address).toBe(a.address)
    expect(new BurnerWalletAdapter({ storage: new MemoryStorage() }).address).not.toBe(a.address)
    expect(storage.getItem(BURNER_STORAGE_KEY)).toBeTruthy()
  })

  it('signTransaction signs', async () => {
    const kp = Keypair.generate()
    const a = new BurnerWalletAdapter({ keypair: kp, storage: new MemoryStorage() })
    await a.connect()
    const signed = await a.signTransaction(tx(kp))
    expect(signed.verifySignatures()).toBe(true)
  })

  it('signAllTransactions signs every transaction', async () => {
    const kp = Keypair.generate()
    const a = new BurnerWalletAdapter({ keypair: kp, storage: new MemoryStorage() })
    await a.connect()
    const out = await a.signAllTransactions([tx(kp), tx(kp), tx(kp)])
    expect(out).toHaveLength(3)
    for (const t of out) expect(t.verifySignatures()).toBe(true)
  })

  it('signMessage returns a detached signature that verifies', async () => {
    const kp = Keypair.generate()
    const a = new BurnerWalletAdapter({ keypair: kp, storage: new MemoryStorage() })
    await a.connect()
    const msg = new TextEncoder().encode('hello')
    const sig = await a.signMessage(msg)
    expect(nacl.sign.detached.verify(msg, sig, kp.publicKey.toBytes())).toBe(true)
  })

  it('refuses to sign before connect', async () => {
    const kp = Keypair.generate()
    const a = new BurnerWalletAdapter({ keypair: kp, storage: new MemoryStorage() })
    await expect(a.signTransaction(tx(kp))).rejects.toThrow()
    await expect(a.signMessage(new Uint8Array([1]))).rejects.toThrow()
  })

  it('is sign-only: sendTransaction is not implemented', async () => {
    const a = new BurnerWalletAdapter({ storage: new MemoryStorage() })
    await expect(a.sendTransaction()).rejects.toThrow(/sign-only/)
  })

  it('disconnect clears the public key', async () => {
    const a = new BurnerWalletAdapter({ storage: new MemoryStorage() })
    await a.connect()
    await a.disconnect()
    expect(a.connected).toBe(false)
  })
})

describe('createBurnerIfAllowed refusal', () => {
  const on = { VITE_ENABLE_BURNER: '1' }
  const storage = () => new MemoryStorage()

  it('registers on a local validator when the flag is on', async () => {
    const { connection } = mockConnection()
    const g = await createBurnerIfAllowed(connection, { env: on, storage: storage() })
    expect(g.adapter).toBeInstanceOf(BurnerWalletAdapter)
  })
  it('refuses when the flag is off', async () => {
    const { connection } = mockConnection()
    const g = await createBurnerIfAllowed(connection, { env: {}, storage: storage() })
    expect(g.adapter).toBeNull()
    expect(g.reason).toMatch(/VITE_ENABLE_BURNER/)
  })
  for (const name of ['devnet', 'mainnet-beta', 'testnet'] as const) {
    it(`refuses on ${name}`, async () => {
      const { connection } = mockConnection({ genesis: GENESIS_HASHES[name] })
      const g = await createBurnerIfAllowed(connection, { env: on, storage: storage() })
      expect(g.adapter).toBeNull()
      expect(g.reason).toMatch(/Refusing/)
    })
  }
  it('refuses a local-looking chain on a public host', async () => {
    const { connection } = mockConnection({ endpoint: 'https://rpc.example.com' })
    expect((await createBurnerIfAllowed(connection, { env: on, storage: storage() })).adapter).toBeNull()
  })
  it('refuses when the RPC is down', async () => {
    const { connection } = mockConnection({ failGenesis: true })
    expect((await createBurnerIfAllowed(connection, { env: on, storage: storage() })).adapter).toBeNull()
  })
})
