import { Transaction, type Connection } from '@solana/web3.js'
import bs58 from 'bs58'
import { b58, deriveSharedSecret, encryptPayload } from './crypto'
import { loadConnection, loadKeypair, type KeyValueStorage } from './session'
import { buildSignTransactionUrl, callbackUrl } from './urls'

export interface PrepareSignInput {
  /** A transaction with fee payer and recent blockhash already set (built against the configured RPC). */
  tx: Transaction
  origin: string
  storage?: KeyValueStorage
  now?: number
  base?: string
}

/**
 * The /v1/signTransaction URL for a transaction: payload = encrypt({transaction: base58(tx), session}).
 * The transaction is serialized with requireAllSignatures false because nothing has signed it yet.
 * The caller saves PendingTx metadata, then sets location.href to the returned URL.
 */
export function prepareSignTransaction({ tx, origin, storage = sessionStorage, now = Date.now(), base }: PrepareSignInput): string {
  const keypair = loadKeypair(storage, now)
  const conn = loadConnection(storage, now)
  if (!keypair || !conn) throw new Error('Connect with the deeplink first (the session expired or was never opened).')
  const shared = deriveSharedSecret(b58.decode(conn.phantomPublicKey), keypair.secretKey)
  const serialized = tx.serialize({ requireAllSignatures: false, verifySignatures: false })
  const { nonce, data } = encryptPayload({ transaction: bs58.encode(serialized), session: conn.session }, shared)
  return buildSignTransactionUrl({
    dappPublicKey: b58.encode(keypair.publicKey),
    nonce,
    redirectLink: callbackUrl(origin, 'signed'),
    payload: data,
    base,
  })
}

/**
 * After the redirect: take Phantom's signed transaction, send the raw bytes to the configured RPC
 * ourselves and confirm. The deprecated signAndSendTransaction deeplink is never used.
 */
export async function sendSignedTransaction(
  connection: Connection,
  signedBase58: string,
  strategy: { blockhash: string; lastValidBlockHeight: number; expectedMessage: string },
): Promise<string> {
  const tx = Transaction.from(bs58.decode(signedBase58))
  if (tx.recentBlockhash !== strategy.blockhash) throw new Error("The wallet changed the transaction's blockhash. Not sending it.")
  if (!strategy.expectedMessage || bs58.encode(tx.serializeMessage()) !== strategy.expectedMessage) throw new Error('The wallet changed the requested transaction. Not sending it.')
  const signature = await connection.sendRawTransaction(tx.serialize())
  const res = await connection.confirmTransaction({ signature, ...strategy }, 'confirmed')
  if (res.value.err) throw new Error(`The cluster rejected the transaction: ${JSON.stringify(res.value.err)}`)
  return signature
}
