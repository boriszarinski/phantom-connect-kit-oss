import { b58, decryptPayload, deriveSharedSecret } from './crypto'
import { loadConnection, loadKeypair, saveConnection, type DeeplinkConnection, type KeyValueStorage } from './session'

export type CallbackResult =
  | { type: 'none' }
  | { type: 'connected'; connection: DeeplinkConnection }
  | { type: 'signed'; transaction: string }
  | { type: 'error'; code: string; message: string }

/** Phantom returns errorCode and errorMessage as query params. Some builds send one JSON blob. */
export function parseErrorParams(params: URLSearchParams): { code: string; message: string } | null {
  const code = params.get('errorCode')
  const message = params.get('errorMessage')
  if (code === null && message === null) return null
  if (message && message.trim().startsWith('{')) {
    try {
      const j = JSON.parse(message) as { errorCode?: string | number; errorMessage?: string; message?: string }
      return { code: String(j.errorCode ?? code ?? 'unknown'), message: j.errorMessage ?? j.message ?? message }
    } catch {
      /* fall through to the plain strings */
    }
  }
  if (code && code.trim().startsWith('{')) {
    try {
      const j = JSON.parse(code) as { errorCode?: string | number; errorMessage?: string }
      return { code: String(j.errorCode ?? 'unknown'), message: j.errorMessage ?? message ?? 'Request failed' }
    } catch {
      /* fall through */
    }
  }
  return { code: code ?? 'unknown', message: message ?? 'The wallet reported an error.' }
}

export interface ParseOptions {
  storage?: KeyValueStorage
  now?: number
}

/**
 * Reads a /phantom-callback query string and returns what happened. Pure: it does not touch the URL.
 *
 * - connect return: phantom_encryption_public_key, nonce, data (base58). shared = box.before(phantomPk, dappSecret),
 *   data opens to JSON {public_key, session}.
 * - signTransaction return (?step=signed): nonce, data opens to {transaction} (base58).
 */
export function parseCallback(search: string, opts: ParseOptions = {}): CallbackResult {
  const params = new URLSearchParams(search)
  const err = parseErrorParams(params)
  if (err) return { type: 'error', ...err }

  const data = params.get('data')
  const nonce = params.get('nonce')
  if (!data || !nonce) return { type: 'none' }

  const storage = opts.storage ?? sessionStorage
  const now = opts.now ?? Date.now()
  const keypair = loadKeypair(storage, now)
  if (!keypair) {
    return { type: 'error', code: 'session-expired', message: 'The deeplink session expired (30 minutes) or was lost. Connect again.' }
  }

  const phantomPk = params.get('phantom_encryption_public_key')
  try {
    if (phantomPk) {
      const shared = deriveSharedSecret(b58.decode(phantomPk), keypair.secretKey)
      const body = decryptPayload<{ public_key: string; session: string }>(data, nonce, shared)
      const connection: DeeplinkConnection = { address: body.public_key, session: body.session, phantomPublicKey: phantomPk }
      saveConnection(connection, storage, now)
      return { type: 'connected', connection }
    }
    const conn = loadConnection(storage, now)
    if (!conn) return { type: 'error', code: 'no-connection', message: 'No connected Phantom session to verify this response against.' }
    const shared = deriveSharedSecret(b58.decode(conn.phantomPublicKey), keypair.secretKey)
    const body = decryptPayload<{ transaction: string }>(data, nonce, shared)
    return { type: 'signed', transaction: body.transaction }
  } catch (e) {
    return { type: 'error', code: 'decrypt-failed', message: (e as Error).message }
  }
}

/** True when a path looks like a Phantom return, so the app knows to consume it. */
export function isCallbackLocation(pathname: string, search: string): boolean {
  if (pathname.endsWith('/phantom-callback')) return true
  const p = new URLSearchParams(search)
  return p.has('errorCode') || (p.has('nonce') && p.has('data'))
}

/**
 * Parses the current location, then strips the query with history.replaceState so a reload or a
 * shared URL never replays the encrypted parameters.
 */
export function consumeCallback(loc: Pick<Location, 'pathname' | 'search'> = location, opts: ParseOptions = {}): CallbackResult {
  if (!isCallbackLocation(loc.pathname, loc.search)) return { type: 'none' }
  const result = parseCallback(loc.search, opts)
  history.replaceState(null, '', '/')
  return result
}
