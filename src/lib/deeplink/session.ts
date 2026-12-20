import { b58, type DappKeypair } from './crypto'

/** The dapp keypair must survive the app switch, so it lives in sessionStorage for 30 minutes. */
export const SESSION_TTL_MS = 30 * 60 * 1000

export interface KeyValueStorage {
  getItem(key: string): string | null
  setItem(key: string, value: string): void
  removeItem(key: string): void
}

const KEYPAIR_KEY = 'pck-dl-keypair'
const CONNECTION_KEY = 'pck-dl-connection'
const PENDING_KEY = 'pck-dl-pending-tx'

function defaultStorage(): KeyValueStorage {
  return sessionStorage
}

interface Stamped<T> {
  at: number
  value: T
}

function read<T>(storage: KeyValueStorage, key: string, now: number): T | null {
  const raw = storage.getItem(key)
  if (!raw) return null
  try {
    const s = JSON.parse(raw) as Stamped<T>
    if (now - s.at > SESSION_TTL_MS) {
      storage.removeItem(key)
      return null
    }
    return s.value
  } catch {
    storage.removeItem(key)
    return null
  }
}

function write<T>(storage: KeyValueStorage, key: string, value: T, now: number): void {
  storage.setItem(key, JSON.stringify({ at: now, value } satisfies Stamped<T>))
}

export interface StoredKeypair {
  publicKey: string
  secretKey: string
}

export function saveKeypair(kp: DappKeypair, storage: KeyValueStorage = defaultStorage(), now = Date.now()): void {
  write<StoredKeypair>(storage, KEYPAIR_KEY, { publicKey: b58.encode(kp.publicKey), secretKey: b58.encode(kp.secretKey) }, now)
}

export function loadKeypair(storage: KeyValueStorage = defaultStorage(), now = Date.now()): DappKeypair | null {
  const v = read<StoredKeypair>(storage, KEYPAIR_KEY, now)
  return v ? { publicKey: b58.decode(v.publicKey), secretKey: b58.decode(v.secretKey) } : null
}

/** What Phantom told us at connect: the wallet address and the session token to quote on later requests. */
export interface DeeplinkConnection {
  address: string
  session: string
  phantomPublicKey: string
}

export function saveConnection(c: DeeplinkConnection, storage: KeyValueStorage = defaultStorage(), now = Date.now()): void {
  write(storage, CONNECTION_KEY, c, now)
}

export function loadConnection(storage: KeyValueStorage = defaultStorage(), now = Date.now()): DeeplinkConnection | null {
  return read<DeeplinkConnection>(storage, CONNECTION_KEY, now)
}

/** Metadata about a transaction that is out being signed, so the page can finish after the redirect. */
export interface PendingTx {
  /** Base58 serialized message: binds the callback to the exact requested instructions. */
  expectedMessage: string
  from: string
  to: string
  kind: 'sol' | 'spl'
  lamports?: string
  amount?: string
  rpcUrl: string
  cluster: string
  beforeFrom: number
  beforeTo: number
  blockhash: string
  lastValidBlockHeight: number
}

export function savePending(p: PendingTx, storage: KeyValueStorage = defaultStorage(), now = Date.now()): void {
  write(storage, PENDING_KEY, p, now)
}

export function loadPending(storage: KeyValueStorage = defaultStorage(), now = Date.now()): PendingTx | null {
  return read<PendingTx>(storage, PENDING_KEY, now)
}

export function clearPending(storage: KeyValueStorage = defaultStorage()): void {
  storage.removeItem(PENDING_KEY)
}

export function clearSession(storage: KeyValueStorage = defaultStorage()): void {
  for (const k of [KEYPAIR_KEY, CONNECTION_KEY, PENDING_KEY]) storage.removeItem(k)
}
