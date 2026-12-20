import { Keypair, SystemProgram, Transaction } from '@solana/web3.js'
import { describe, expect, it, vi } from 'vitest'
import { mockConnection } from '../test-utils'
import { signThenSend, transferSolTx } from './tx'

/** A sign-only wallet double: throws if anything tries to send. */
function signOnlyWallet(kp = Keypair.generate()) {
  const signTransaction = vi.fn(async (tx: Transaction) => {
    tx.partialSign(kp)
    return tx
  })
  const signAndSendTransaction = vi.fn(() => {
    throw new Error('signAndSendTransaction must never be called')
  })
  const sendTransaction = vi.fn(() => {
    throw new Error('sendTransaction must never be called')
  })
  return { kp, publicKey: kp.publicKey, signTransaction, signAndSendTransaction, sendTransaction }
}

describe('signThenSend', () => {
  it('signs only, then sends the raw bytes itself', async () => {
    const w = signOnlyWallet()
    const { connection, sent, blockhash } = mockConnection()
    const tx = transferSolTx(w.publicKey, Keypair.generate().publicKey, 1000)
    const sig = await signThenSend(w, tx, connection)
    expect(sig).toMatch(/^SigSimulated/)
    expect(w.signTransaction).toHaveBeenCalledTimes(1)
    expect(w.signAndSendTransaction).not.toHaveBeenCalled()
    expect(w.sendTransaction).not.toHaveBeenCalled()
    expect(sent).toHaveLength(1)
    const roundTrip = Transaction.from(sent[0] as Uint8Array)
    expect(roundTrip.recentBlockhash).toBe(blockhash)
    expect(roundTrip.feePayer?.equals(w.publicKey)).toBe(true)
    expect(roundTrip.verifySignatures()).toBe(true)
  })

  it('sets the fee payer and blockhash from the configured connection', async () => {
    const w = signOnlyWallet()
    const { connection, blockhash } = mockConnection()
    const tx = new Transaction().add(SystemProgram.transfer({ fromPubkey: w.publicKey, toPubkey: Keypair.generate().publicKey, lamports: 1 }))
    await signThenSend(w, tx, connection)
    expect(tx.recentBlockhash).toBe(blockhash)
  })

  it('refuses when the wallet changes the blockhash', async () => {
    const w = signOnlyWallet()
    w.signTransaction.mockImplementationOnce(async (tx: Transaction) => {
      tx.recentBlockhash = Keypair.generate().publicKey.toBase58()
      tx.partialSign(w.kp)
      return tx
    })
    const { connection, sent } = mockConnection()
    await expect(signThenSend(w, transferSolTx(w.publicKey, Keypair.generate().publicKey, 1), connection)).rejects.toThrow(/blockhash/)
    expect(sent).toHaveLength(0)
  })

  it('refuses when the wallet did not sign', async () => {
    const w = signOnlyWallet()
    w.signTransaction.mockImplementationOnce(async (tx: Transaction) => tx)
    const { connection, sent } = mockConnection()
    await expect(signThenSend(w, transferSolTx(w.publicKey, Keypair.generate().publicKey, 1), connection)).rejects.toThrow(/did not sign/)
    expect(sent).toHaveLength(0)
  })

  it('needs a connected wallet that can sign', async () => {
    const { connection } = mockConnection()
    const tx = transferSolTx(Keypair.generate().publicKey, Keypair.generate().publicKey, 1)
    await expect(signThenSend({ publicKey: null, signTransaction: async (t) => t }, tx, connection)).rejects.toThrow(/Connect/)
    await expect(signThenSend({ publicKey: Keypair.generate().publicKey }, tx, connection)).rejects.toThrow(/cannot sign/)
  })
})
