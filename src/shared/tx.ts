import { Connection, PublicKey, SystemProgram, Transaction } from '@solana/web3.js'

/** Anything that can sign a legacy transaction without sending it: Phantom, the Demo Wallet, a test double. */
export interface SignOnlyWallet {
  publicKey: PublicKey | null
  signTransaction?: (tx: Transaction) => Promise<Transaction>
}

export const SIGN_ONLY_REASON =
  'Phantom cannot add a custom RPC, so on localnet the wallet must never be asked to send. The page builds the transaction against its own RPC, asks the wallet to sign only, then submits the raw bytes itself.'

/** A plain SOL transfer, not yet signed. */
export function transferSolTx(from: PublicKey, to: PublicKey, lamports: number | bigint): Transaction {
  return new Transaction().add(SystemProgram.transfer({ fromPubkey: from, toPubkey: to, lamports }))
}

/**
 * Signs with signTransaction ONLY, then sends the raw bytes to the configured RPC and confirms.
 *
 * Replay window: a signed transaction stays valid until its blockhash expires (about 60 to 90 seconds
 * on a public cluster). A localnet blockhash does not exist on devnet or mainnet, so a localnet
 * signature cannot be replayed there, but on a public cluster the signed bytes are a bearer
 * instruction until lastValidBlockHeight passes. Do not log or store them.
 */
export async function signThenSend(wallet: SignOnlyWallet, tx: Transaction, connection: Connection): Promise<string> {
  const payer = wallet.publicKey
  if (!payer) throw new Error('Connect a wallet first.')
  if (!wallet.signTransaction) throw new Error('This wallet cannot sign transactions.')
  const { blockhash, lastValidBlockHeight } = await connection.getLatestBlockhash('confirmed')
  tx.feePayer = payer
  tx.recentBlockhash = blockhash
  const signed = await wallet.signTransaction(tx)
  if (signed.recentBlockhash !== blockhash) throw new Error("The wallet changed the transaction's blockhash. Not sending it.")
  if (!signed.signatures.some((s) => s.publicKey.equals(payer) && s.signature)) {
    throw new Error('The wallet did not sign the transaction.')
  }
  const signature = await connection.sendRawTransaction(signed.serialize())
  const result = await connection.confirmTransaction({ signature, blockhash, lastValidBlockHeight }, 'confirmed')
  if (result.value.err) throw new Error(`The cluster rejected the transaction: ${JSON.stringify(result.value.err)}`)
  return signature
}
