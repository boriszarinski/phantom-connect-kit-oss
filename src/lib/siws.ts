import bs58 from 'bs58'
import nacl from 'tweetnacl'

/**
 * Sign-In-With-Solana, generic. The message format is fixed (see buildChallenge):
 *
 *   {domain} wants you to sign in with your Solana account:
 *   {address}
 *
 *   {statement}
 *
 *   URI: {uri}
 *   Cluster: {cluster}
 *   Nonce: {nonce}
 *   Issued At: {ISO 8601}
 *   Expiration Time: {ISO 8601}
 */

export const DEFAULT_TTL_SECONDS = 5 * 60
export const DEFAULT_SKEW_SECONDS = 30

export interface ChallengeInput {
  domain: string
  address: string
  statement?: string
  uri: string
  cluster: string
  /** Defaults to 16 random bytes in base58. */
  nonce?: string
  ttlSeconds?: number
  /** Defaults to the current time. */
  issuedAt?: Date
  appName?: string
}

export interface Challenge {
  domain: string
  address: string
  statement: string
  uri: string
  cluster: string
  nonce: string
  issuedAt: string
  expirationTime: string
}

export function generateNonce(bytes = 16): string {
  return bs58.encode(nacl.randomBytes(bytes))
}

export function defaultStatement(appName = 'this app'): string {
  return `Sign in to ${appName}. This request does not cost anything.`
}

export function formatChallenge(c: Challenge): string {
  return [
    `${c.domain} wants you to sign in with your Solana account:`,
    c.address,
    '',
    c.statement,
    '',
    `URI: ${c.uri}`,
    `Cluster: ${c.cluster}`,
    `Nonce: ${c.nonce}`,
    `Issued At: ${c.issuedAt}`,
    `Expiration Time: ${c.expirationTime}`,
  ].join('\n')
}

export function buildChallenge(input: ChallengeInput): { message: string; challenge: Challenge } {
  const issued = input.issuedAt ?? new Date()
  const ttl = input.ttlSeconds ?? DEFAULT_TTL_SECONDS
  const challenge: Challenge = {
    domain: input.domain,
    address: input.address,
    statement: input.statement ?? defaultStatement(input.appName),
    uri: input.uri,
    cluster: input.cluster,
    nonce: input.nonce ?? generateNonce(),
    issuedAt: issued.toISOString(),
    expirationTime: new Date(issued.getTime() + ttl * 1000).toISOString(),
  }
  return { message: formatChallenge(challenge), challenge }
}

/** Parses a message built by buildChallenge. Throws on any other shape. */
export function parseChallenge(message: string): Challenge {
  const lines = message.split('\n')
  const head = /^(.+) wants you to sign in with your Solana account:$/.exec(lines[0] ?? '')
  if (!head || lines.length < 10) throw new Error('Not a sign-in message.')
  const field = (prefix: string, line: string | undefined): string => {
    if (!line?.startsWith(prefix)) throw new Error(`Missing field: ${prefix.replace(': ', '')}`)
    return line.slice(prefix.length)
  }
  const n = lines.length
  if (lines[2] !== '' || lines[n - 6] !== '') throw new Error('Malformed sign-in message.')
  return {
    domain: head[1] as string,
    address: lines[1] as string,
    statement: lines.slice(3, n - 6).join('\n'),
    uri: field('URI: ', lines[n - 5]),
    cluster: field('Cluster: ', lines[n - 4]),
    nonce: field('Nonce: ', lines[n - 3]),
    issuedAt: field('Issued At: ', lines[n - 2]),
    expirationTime: field('Expiration Time: ', lines[n - 1]),
  }
}

export interface CheckOptions {
  domain: string
  cluster: string
  now?: Date
  skewSeconds?: number
  /** When set, the message address must equal it. */
  address?: string
}

export type CheckResult = { ok: true } | { ok: false; reason: string }

const NONCE_SHAPE = /^[1-9A-HJ-NP-Za-km-z]{16,}$|^[0-9a-f]{32,}$/

/** Domain, cluster, expiry, not-before skew and nonce shape. Signature and nonce burn are separate steps. */
export function checkChallenge(c: Challenge, opts: CheckOptions): CheckResult {
  const now = (opts.now ?? new Date()).getTime()
  const skew = (opts.skewSeconds ?? DEFAULT_SKEW_SECONDS) * 1000
  if (c.domain !== opts.domain) return { ok: false, reason: `Wrong domain: signed for ${c.domain}, expected ${opts.domain}.` }
  if (c.cluster !== opts.cluster) return { ok: false, reason: `Wrong cluster: signed for ${c.cluster}, expected ${opts.cluster}.` }
  if (opts.address && c.address !== opts.address) return { ok: false, reason: 'The message is for a different address.' }
  const issued = Date.parse(c.issuedAt)
  const expires = Date.parse(c.expirationTime)
  if (Number.isNaN(issued) || Number.isNaN(expires)) return { ok: false, reason: 'Invalid timestamps.' }
  if (issued - now > skew) return { ok: false, reason: 'The message is issued in the future (beyond the allowed clock skew).' }
  if (now > expires) return { ok: false, reason: 'The sign-in request has expired.' }
  if (!NONCE_SHAPE.test(c.nonce)) return { ok: false, reason: 'The nonce has the wrong shape.' }
  return { ok: true }
}

/** tweetnacl detached ed25519 verify against the base58 address bytes. */
export function verifySignature(message: string, signature: Uint8Array, address: string): boolean {
  try {
    const pk = bs58.decode(address)
    if (pk.length !== 32 || signature.length !== 64) return false
    return nacl.sign.detached.verify(new TextEncoder().encode(message), signature, pk)
  } catch {
    return false
  }
}

/**
 * In-memory nonce store for demos and tests: single use, with an expiry sweep.
 * A real server keeps this in a database or cache (see the README server sample).
 */
export class NonceStore {
  private readonly nonces = new Map<string, number>()

  constructor(private readonly ttlMs = DEFAULT_TTL_SECONDS * 1000) {}

  issue(now = Date.now()): string {
    this.sweep(now)
    const nonce = generateNonce()
    this.nonces.set(nonce, now + this.ttlMs)
    return nonce
  }

  /** Burns the nonce. Returns false when it is unknown, already used or expired. */
  consume(nonce: string, now = Date.now()): boolean {
    const expiry = this.nonces.get(nonce)
    this.nonces.delete(nonce)
    return expiry !== undefined && now <= expiry
  }

  sweep(now = Date.now()): number {
    let removed = 0
    for (const [n, exp] of this.nonces) {
      if (exp < now) {
        this.nonces.delete(n)
        removed++
      }
    }
    return removed
  }

  get size(): number {
    return this.nonces.size
  }
}

export interface VerifyInput {
  message: string
  signature: Uint8Array
  domain: string
  cluster: string
  store: NonceStore
  now?: Date
}

/** Full check in the right order: signature, fields, then burn the nonce last. */
export function verifySignIn(input: VerifyInput): { ok: true; address: string } | { ok: false; reason: string } {
  let challenge: Challenge
  try {
    challenge = parseChallenge(input.message)
  } catch (e) {
    return { ok: false, reason: (e as Error).message }
  }
  if (!verifySignature(input.message, input.signature, challenge.address)) return { ok: false, reason: 'The signature does not match the address.' }
  const check = checkChallenge(challenge, { domain: input.domain, cluster: input.cluster, now: input.now })
  if (!check.ok) return check
  if (!input.store.consume(challenge.nonce, (input.now ?? new Date()).getTime())) {
    return { ok: false, reason: 'The nonce was already used or is unknown.' }
  }
  return { ok: true, address: challenge.address }
}
