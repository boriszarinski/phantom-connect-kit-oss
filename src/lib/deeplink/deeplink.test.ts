import { Keypair, SystemProgram, Transaction } from '@solana/web3.js'
import bs58 from 'bs58'
import nacl from 'tweetnacl'
import { afterEach, describe, expect, it, vi } from 'vitest'
import { readFileSync, readdirSync, statSync } from 'node:fs'
import { join } from 'node:path'
import { PhantomSim } from '../../../e2e/phantom-sim'
import { MemoryStorage } from '../../test-utils'
import {
  SESSION_TTL_MS,
  buildConnectUrl,
  buildSignTransactionUrl,
  callbackUrl,
  decryptPayload,
  deriveSharedSecret,
  encryptPayload,
  generateDappKeypair,
  loadConnection,
  loadKeypair,
  loadPending,
  parseCallback,
  parseErrorParams,
  phantomClusterFor,
  prepareSignTransaction,
  saveKeypair,
  savePending,
} from './index'

const ORIGIN = 'https://app.example.com'
const search = (url: string) => new URL(url).search

describe('crypto round trip', () => {
  it('encrypts and decrypts with a shared secret', () => {
    const a = nacl.box.keyPair()
    const b = nacl.box.keyPair()
    const s1 = deriveSharedSecret(b.publicKey, a.secretKey)
    const s2 = deriveSharedSecret(a.publicKey, b.secretKey)
    const { nonce, data } = encryptPayload({ hello: 'world', n: 1 }, s1)
    expect(decryptPayload(data, nonce, s2)).toEqual({ hello: 'world', n: 1 })
  })
  it('fails on a wrong key or tampered data', () => {
    const s = nacl.randomBytes(32)
    const { nonce, data } = encryptPayload({ a: 1 }, s)
    expect(() => decryptPayload(data, nonce, nacl.randomBytes(32))).toThrow(/decrypt/)
    const bytes = bs58.decode(data)
    bytes[0] = (bytes[0] ?? 0) ^ 1
    expect(() => decryptPayload(bs58.encode(bytes), nonce, s)).toThrow(/decrypt/)
  })
})

describe('exact URL builders', () => {
  it('connect URL: order, encoding and params', () => {
    expect(
      buildConnectUrl({
        appUrl: 'https://app.example.com/lab page',
        dappPublicKey: 'DappPk111',
        redirectLink: 'https://app.example.com/phantom-callback',
        cluster: 'devnet',
        base: 'https://phantom.app/ul',
      }),
    ).toBe(
      'https://phantom.app/ul/v1/connect?app_url=https%3A%2F%2Fapp.example.com%2Flab%20page&dapp_encryption_public_key=DappPk111&redirect_link=https%3A%2F%2Fapp.example.com%2Fphantom-callback&cluster=devnet',
    )
  })
  it('signTransaction URL', () => {
    expect(
      buildSignTransactionUrl({
        dappPublicKey: 'DappPk111',
        nonce: 'Nonce222',
        redirectLink: 'https://app.example.com/phantom-callback?step=signed',
        payload: 'Payload333',
        base: 'https://phantom.com/ul',
      }),
    ).toBe(
      'https://phantom.com/ul/v1/signTransaction?dapp_encryption_public_key=DappPk111&nonce=Nonce222&redirect_link=https%3A%2F%2Fapp.example.com%2Fphantom-callback%3Fstep%3Dsigned&payload=Payload333',
    )
  })
  it('never targets the deprecated signAndSendTransaction deeplink', () => {
    const src = readdirSync(__dirname)
      .filter((f) => f.endsWith('.ts') && !f.endsWith('.test.ts'))
      .map((f) => readFileSync(join(__dirname, f), 'utf8'))
      .join('\n')
    expect(src).not.toMatch(/v1\/signAndSendTransaction\b/)
  })
  it('callback URLs and the localnet to devnet mapping', () => {
    expect(callbackUrl(ORIGIN)).toBe(`${ORIGIN}/phantom-callback`)
    expect(callbackUrl(ORIGIN, 'signed')).toBe(`${ORIGIN}/phantom-callback?step=signed`)
    expect(phantomClusterFor('localnet')).toBe('devnet')
    expect(phantomClusterFor('mainnet-beta')).toBe('mainnet-beta')
  })
})

describe('session storage and TTL', () => {
  it('keeps the keypair for 30 minutes then drops it', () => {
    const s = new MemoryStorage()
    const kp = generateDappKeypair()
    saveKeypair(kp, s, 1_000)
    expect(loadKeypair(s, 1_000 + SESSION_TTL_MS - 1)?.publicKey).toEqual(kp.publicKey)
    expect(loadKeypair(s, 1_000 + SESSION_TTL_MS + 1)).toBeNull()
    expect(s.getItem('pck-dl-keypair')).toBeNull()
  })
  it('survives a corrupt entry', () => {
    const s = new MemoryStorage()
    s.setItem('pck-dl-keypair', '{nope')
    expect(loadKeypair(s)).toBeNull()
  })
  it('pending transaction metadata round trips and expires', () => {
    const s = new MemoryStorage()
    const p = { expectedMessage: 'message', from: 'a', to: 'b', kind: 'sol' as const, lamports: '5', rpcUrl: 'http://127.0.0.1:28899', cluster: 'localnet', beforeFrom: 1, beforeTo: 2, blockhash: 'h', lastValidBlockHeight: 9 }
    savePending(p, s, 0)
    expect(loadPending(s, 10)).toEqual(p)
    expect(loadPending(s, SESSION_TTL_MS + 1)).toBeNull()
  })
})

describe('callback parsing', () => {
  it('parses a connect return from the Phantom simulator', () => {
    const s = new MemoryStorage()
    const kp = generateDappKeypair()
    saveKeypair(kp, s)
    const sim = new PhantomSim()
    const url = buildConnectUrl({ appUrl: ORIGIN, dappPublicKey: bs58.encode(kp.publicKey), redirectLink: callbackUrl(ORIGIN), cluster: 'devnet' })
    const res = parseCallback(search(sim.handleConnect(url).redirect), { storage: s })
    expect(res.type).toBe('connected')
    if (res.type !== 'connected') return
    expect(res.connection.address).toBe(sim.address)
    expect(res.connection.session.length).toBeGreaterThan(20)
    expect(loadConnection(s)?.address).toBe(sim.address)
  })

  it('full connect then signTransaction round trip against the simulator', () => {
    const s = new MemoryStorage()
    const kp = generateDappKeypair()
    saveKeypair(kp, s)
    const sim = new PhantomSim()
    const connectUrl = buildConnectUrl({ appUrl: ORIGIN, dappPublicKey: bs58.encode(kp.publicKey), redirectLink: callbackUrl(ORIGIN), cluster: 'devnet' })
    parseCallback(search(sim.handleConnect(connectUrl).redirect), { storage: s })

    const tx = new Transaction().add(SystemProgram.transfer({ fromPubkey: sim.keypair.publicKey, toPubkey: Keypair.generate().publicKey, lamports: 42 }))
    tx.feePayer = sim.keypair.publicKey
    tx.recentBlockhash = Keypair.generate().publicKey.toBase58()
    const signUrl = prepareSignTransaction({ tx, origin: ORIGIN, storage: s })
    expect(signUrl).toMatch(/^https:\/\/phantom\.app\/ul\/v1\/signTransaction\?dapp_encryption_public_key=/)
    expect(signUrl).toContain(encodeURIComponent(`${ORIGIN}/phantom-callback?step=signed`))

    const back = sim.handleSign(signUrl)
    expect(back.redirect.startsWith(`${ORIGIN}/phantom-callback?step=signed&`)).toBe(true)
    const res = parseCallback(search(back.redirect), { storage: s })
    expect(res.type).toBe('signed')
    if (res.type !== 'signed') return
    const signed = Transaction.from(bs58.decode(res.transaction))
    expect(signed.verifySignatures()).toBe(true)
    expect(signed.recentBlockhash).toBe(tx.recentBlockhash)
  })

  it('prepareSignTransaction needs a connected session', () => {
    const tx = new Transaction()
    expect(() => prepareSignTransaction({ tx, origin: ORIGIN, storage: new MemoryStorage() })).toThrow(/Connect/)
  })

  it('errorCode and errorMessage as query params', () => {
    const r = parseCallback('?errorCode=4001&errorMessage=User%20rejected%20the%20request.')
    expect(r).toEqual({ type: 'error', code: '4001', message: 'User rejected the request.' })
  })
  it('tolerates a JSON error blob in either param', () => {
    const blob = encodeURIComponent(JSON.stringify({ errorCode: 4001, errorMessage: 'nope' }))
    expect(parseErrorParams(new URLSearchParams(`errorMessage=${blob}`))).toEqual({ code: '4001', message: 'nope' })
    expect(parseErrorParams(new URLSearchParams(`errorCode=${blob}`))).toEqual({ code: '4001', message: 'nope' })
    expect(parseErrorParams(new URLSearchParams('errorMessage=%7Bbroken'))?.message).toBe('{broken')
  })
  it('returns none without params', () => {
    expect(parseCallback('')).toEqual({ type: 'none' })
  })
  it('reports an expired session instead of throwing', () => {
    const r = parseCallback('?nonce=abc&data=def&phantom_encryption_public_key=ghi', { storage: new MemoryStorage() })
    expect(r.type === 'error' && r.code).toBe('session-expired')
  })
  it('reports a tampered response', () => {
    const s = new MemoryStorage()
    const kp = generateDappKeypair()
    saveKeypair(kp, s)
    const sim = new PhantomSim()
    const url = buildConnectUrl({ appUrl: ORIGIN, dappPublicKey: bs58.encode(kp.publicKey), redirectLink: callbackUrl(ORIGIN), cluster: 'devnet' })
    const q = new URLSearchParams(search(sim.handleConnect(url).redirect))
    const data = bs58.decode(q.get('data') as string)
    data[3] = (data[3] ?? 0) ^ 255
    q.set('data', bs58.encode(data))
    const r = parseCallback(`?${q.toString()}`, { storage: s })
    expect(r.type === 'error' && r.code).toBe('decrypt-failed')
  })
})

describe('no secrets in logs', () => {
  afterEach(() => vi.restoreAllMocks())

  it('a full round trip logs nothing, and storage never holds the wallet secret', () => {
    const spies = (['log', 'info', 'warn', 'error', 'debug'] as const).map((m) => vi.spyOn(console, m).mockImplementation(() => {}))
    const s = new MemoryStorage()
    const kp = generateDappKeypair()
    saveKeypair(kp, s)
    const sim = new PhantomSim()
    const url = buildConnectUrl({ appUrl: ORIGIN, dappPublicKey: bs58.encode(kp.publicKey), redirectLink: callbackUrl(ORIGIN), cluster: 'devnet' })
    parseCallback(search(sim.handleConnect(url).redirect), { storage: s })
    parseCallback('?errorCode=1&errorMessage=x', { storage: s })
    for (const spy of spies) expect(spy).not.toHaveBeenCalled()
    expect(s.dump()).not.toContain(bs58.encode(sim.keypair.secretKey))
    expect(s.dump()).not.toContain(bs58.encode(sim.box.secretKey))
  })

  it('no source file under src/lib or src/shared calls console', () => {
    const walk = (dir: string): string[] =>
      readdirSync(dir).flatMap((f) => {
        const p = join(dir, f)
        return statSync(p).isDirectory() ? walk(p) : [p]
      })
    const root = join(__dirname, '..', '..')
    const files = [...walk(join(root, 'lib')), ...walk(join(root, 'shared'))].filter((f) => /\.(ts|tsx)$/.test(f) && !f.endsWith('.test.ts'))
    expect(files.length).toBeGreaterThan(10)
    for (const f of files) expect(readFileSync(f, 'utf8'), f).not.toMatch(/console\.(log|info|debug|warn|error)/)
  })
})
