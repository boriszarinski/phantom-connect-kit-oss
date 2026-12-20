import { Keypair, SystemProgram, Transaction, type Connection } from '@solana/web3.js'
import bs58 from 'bs58'
import { expect, it, vi } from 'vitest'
import { sendSignedTransaction } from './sign'

it('rejects a changed recipient or amount even when the blockhash is unchanged', async () => {
  const payer = Keypair.generate()
  const to = Keypair.generate().publicKey
  const blockhash = Keypair.generate().publicKey.toBase58()
  const tx = new Transaction({ feePayer: payer.publicKey, recentBlockhash: blockhash }).add(SystemProgram.transfer({ fromPubkey: payer.publicKey, toPubkey: to, lamports: 1 }))
  const expectedMessage = bs58.encode(tx.serializeMessage())
  const sendRawTransaction = vi.fn(async () => 'signature')
  const connection = { sendRawTransaction, confirmTransaction: async () => ({ value: { err: null } }) } as unknown as Connection
  for (const changed of [
    SystemProgram.transfer({ fromPubkey: payer.publicKey, toPubkey: to, lamports: 2 }),
    SystemProgram.transfer({ fromPubkey: payer.publicKey, toPubkey: Keypair.generate().publicKey, lamports: 1 }),
  ]) {
    const other = new Transaction({ feePayer: payer.publicKey, recentBlockhash: blockhash }).add(changed)
    other.sign(payer)
    await expect(sendSignedTransaction(connection, bs58.encode(other.serialize()), { blockhash, lastValidBlockHeight: 100, expectedMessage })).rejects.toThrow('changed the requested transaction')
  }
  expect(sendRawTransaction).not.toHaveBeenCalled()
  tx.sign(payer)
  await expect(sendSignedTransaction(connection, bs58.encode(tx.serialize()), { blockhash, lastValidBlockHeight: 100, expectedMessage })).resolves.toBe('signature')
  expect(sendRawTransaction).toHaveBeenCalledOnce()
})
