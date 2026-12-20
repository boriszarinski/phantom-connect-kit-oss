import nacl from 'tweetnacl'
import bs58 from 'bs58'

/** A fresh x25519 keypair for one deeplink session. The secret never leaves this device. */
export interface DappKeypair {
  publicKey: Uint8Array
  secretKey: Uint8Array
}

export function generateDappKeypair(): DappKeypair {
  const kp = nacl.box.keyPair()
  return { publicKey: kp.publicKey, secretKey: kp.secretKey }
}

/** nacl.box.before(theirPublicKey, mySecretKey): the shared secret both sides derive. */
export function deriveSharedSecret(theirPublicKey: Uint8Array, mySecretKey: Uint8Array): Uint8Array {
  return nacl.box.before(theirPublicKey, mySecretKey)
}

export interface EncryptedPayload {
  /** base58 */
  nonce: string
  /** base58 */
  data: string
}

export function encryptPayload(payload: unknown, sharedSecret: Uint8Array): EncryptedPayload {
  const nonce = nacl.randomBytes(nacl.box.nonceLength)
  const plain = new TextEncoder().encode(JSON.stringify(payload))
  const boxed = nacl.box.after(plain, nonce, sharedSecret)
  return { nonce: bs58.encode(nonce), data: bs58.encode(boxed) }
}

/** Decrypts and parses a base58 `data` and `nonce` pair. Throws when the box does not open. */
export function decryptPayload<T = unknown>(data: string, nonce: string, sharedSecret: Uint8Array): T {
  const opened = nacl.box.open.after(bs58.decode(data), bs58.decode(nonce), sharedSecret)
  if (!opened) throw new Error('Could not decrypt the wallet response (wrong key or tampered data).')
  return JSON.parse(new TextDecoder().decode(opened)) as T
}

export const b58 = { encode: (b: Uint8Array): string => bs58.encode(b), decode: (s: string): Uint8Array => bs58.decode(s) }
