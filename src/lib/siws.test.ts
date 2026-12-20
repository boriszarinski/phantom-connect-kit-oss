import { Keypair } from '@solana/web3.js'
import bs58 from 'bs58'
import nacl from 'tweetnacl'
import { describe, expect, it } from 'vitest'
import {
  NonceStore,
  buildChallenge,
  checkChallenge,
  generateNonce,
  parseChallenge,
  verifySignIn,
  verifySignature,
} from './siws'

const kp = Keypair.generate()
const address = kp.publicKey.toBase58()
const now = new Date('2026-11-10T12:00:00.000Z')
const base = { domain: 'app.example.com', address, uri: 'https://app.example.com', cluster: 'localnet', appName: 'Wallet Lab', issuedAt: now }
const sign = (message: string, key = kp) => nacl.sign.detached(new TextEncoder().encode(message), key.secretKey)

describe('buildChallenge and parseChallenge', () => {
  it('builds the exact message format', () => {
    const { message, challenge } = buildChallenge({ ...base, nonce: 'N0nceN0nceN0nceN0nce' })
    expect(message).toBe(
      [
        'app.example.com wants you to sign in with your Solana account:',
        address,
        '',
        'Sign in to Wallet Lab. This request does not cost anything.',
        '',
        'URI: https://app.example.com',
        'Cluster: localnet',
        'Nonce: N0nceN0nceN0nceN0nce',
        'Issued At: 2026-11-10T12:00:00.000Z',
        'Expiration Time: 2026-11-10T12:05:00.000Z',
      ].join('\n'),
    )
    expect(challenge.expirationTime).toBe('2026-11-10T12:05:00.000Z')
  })
  it('round trips through parseChallenge, including a multi line statement', () => {
    const { message, challenge } = buildChallenge({ ...base, statement: 'line one\nline two' })
    expect(parseChallenge(message)).toEqual(challenge)
  })
  it('honours ttlSeconds', () => {
    expect(buildChallenge({ ...base, ttlSeconds: 60 }).challenge.expirationTime).toBe('2026-11-10T12:01:00.000Z')
  })
  it('nonce is 16+ random bytes in base58', () => {
    const n = generateNonce()
    expect(bs58.decode(n).length).toBe(16)
    expect(generateNonce()).not.toBe(n)
  })
  it('rejects text that is not a sign-in message', () => {
    expect(() => parseChallenge('hello')).toThrow()
    expect(() => parseChallenge('a wants you to sign in with your Solana account:\nx')).toThrow()
  })
})

describe('checkChallenge', () => {
  const opts = { domain: 'app.example.com', cluster: 'localnet', now: new Date(now.getTime() + 1000) }
  it('accepts a valid challenge', () => {
    expect(checkChallenge(buildChallenge(base).challenge, opts)).toEqual({ ok: true })
  })
  it('rejects a wrong domain', () => {
    const r = checkChallenge(buildChallenge({ ...base, domain: 'evil.example' }).challenge, opts)
    expect(r.ok).toBe(false)
    expect(r.ok === false && r.reason).toMatch(/Wrong domain/)
  })
  it('rejects a cluster mismatch', () => {
    const r = checkChallenge(buildChallenge({ ...base, cluster: 'devnet' }).challenge, opts)
    expect(r.ok === false && r.reason).toMatch(/Wrong cluster/)
  })
  it('rejects an expired challenge', () => {
    const r = checkChallenge(buildChallenge(base).challenge, { ...opts, now: new Date(now.getTime() + 6 * 60_000) })
    expect(r.ok === false && r.reason).toMatch(/expired/)
  })
  it('tolerates 30 s of clock skew but not more', () => {
    const c = buildChallenge(base).challenge
    expect(checkChallenge(c, { ...opts, now: new Date(now.getTime() - 29_000) }).ok).toBe(true)
    const r = checkChallenge(c, { ...opts, now: new Date(now.getTime() - 31_000) })
    expect(r.ok === false && r.reason).toMatch(/future/)
  })
  it('rejects a bad nonce shape', () => {
    const r = checkChallenge(buildChallenge({ ...base, nonce: 'short' }).challenge, opts)
    expect(r.ok === false && r.reason).toMatch(/nonce/)
  })
  it('rejects a different expected address', () => {
    const r = checkChallenge(buildChallenge(base).challenge, { ...opts, address: Keypair.generate().publicKey.toBase58() })
    expect(r.ok).toBe(false)
  })
})

describe('verifySignature', () => {
  const { message } = buildChallenge(base)
  it('accepts the signer', () => expect(verifySignature(message, sign(message), address)).toBe(true))
  it('rejects a signature from another key', () => {
    expect(verifySignature(message, sign(message, Keypair.generate()), address)).toBe(false)
  })
  it('rejects a tampered message', () => expect(verifySignature(message + ' ', sign(message), address)).toBe(false))
  it('rejects garbage without throwing', () => {
    expect(verifySignature(message, new Uint8Array(10), address)).toBe(false)
    expect(verifySignature(message, sign(message), 'not-base58-0OIl')).toBe(false)
  })
})

describe('NonceStore and verifySignIn', () => {
  it('burns a nonce on first use (replay is refused)', () => {
    const store = new NonceStore()
    const nonce = store.issue(now.getTime())
    const { message } = buildChallenge({ ...base, nonce })
    const input = { message, signature: sign(message), domain: base.domain, cluster: 'localnet', store, now }
    expect(verifySignIn(input)).toEqual({ ok: true, address })
    const replay = verifySignIn(input)
    expect(replay.ok).toBe(false)
    expect(replay.ok === false && replay.reason).toMatch(/already used/)
  })
  it('refuses a nonce the store never issued', () => {
    const store = new NonceStore()
    const { message } = buildChallenge(base)
    expect(verifySignIn({ message, signature: sign(message), domain: base.domain, cluster: 'localnet', store, now }).ok).toBe(false)
  })
  it('rejects a bad signature before touching the nonce', () => {
    const store = new NonceStore()
    const nonce = store.issue(now.getTime())
    const { message } = buildChallenge({ ...base, nonce })
    const bad = sign(message, Keypair.generate())
    expect(verifySignIn({ message, signature: bad, domain: base.domain, cluster: 'localnet', store, now }).ok).toBe(false)
    expect(store.size).toBe(1)
  })
  it('sweeps expired nonces', () => {
    const store = new NonceStore(1000)
    store.issue(0)
    store.issue(500)
    expect(store.size).toBe(2)
    expect(store.sweep(1200)).toBe(1)
    expect(store.size).toBe(1)
    store.issue(10_000)
    expect(store.size).toBe(1)
  })
  it('refuses an expired nonce even if unswept', () => {
    const store = new NonceStore(1000)
    const n = store.issue(0)
    expect(store.consume(n, 2000)).toBe(false)
  })
})
